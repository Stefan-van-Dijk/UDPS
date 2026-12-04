const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = readFileSync(path.join(__dirname, "../../web/test/mapping-rows.js"), "utf8");
const model = vm.runInNewContext(`${source}\nUDPSMappingRows;`);
const adapterSource = readFileSync(path.join(__dirname, "../../web/test/project-files.js"), "utf8");
const files = vm.runInNewContext(`${adapterSource}\nUDPSProjectFiles;`, { structuredClone });
const plain = value => JSON.parse(JSON.stringify(value));
const ids = rows => Array.from(rows, row => row.id);
const rowId = (propertySet, name, kind, parameter) => JSON.stringify([propertySet, name, kind, parameter]);

function application(id, fields = {}) {
  return {
    id, key: "width", propertySet: "Pset_Test", name: "Width", entity: "IfcDoor", type: "Length",
    override: null, implicitRevit: false, active: true, ...fields
  };
}

function project(rows, standards = { width: "BASE" }) {
  return { rows, standards };
}

test("one exact property/parameter combination forms one row, with standard before local variants", () => {
  const rows = [
    application("window-local", { entity: "IfcWindow", override: "WINDOW_WIDTH" }),
    application("wall-base", { entity: "IfcWall" }),
    application("door-base")
  ];
  const groups = model.build(project(rows));
  assert.deepEqual(Array.from(groups, group => group.parameter), ["BASE", "WINDOW_WIDTH"]);
  assert.equal(groups[0].id, rowId("Pset_Test", "Width", "named", "BASE"));
  assert.equal(groups[0].familyId, JSON.stringify(["Pset_Test", "Width"]));
  assert.equal(groups[0].isStandard, true);
  assert.deepEqual(Array.from(groups[0].baseKeys), ["width"]);
  assert.deepEqual(ids(groups[0].applications), ["wall-base", "door-base"]);
  assert.equal(groups[1].isStandard, false);
  assert.deepEqual(ids(groups[1].applications), ["window-local"]);
  assert.equal(groups[1].familyApplications.length, 3);
});

test("a shared source key can span separate real propertysets and renamed IFC properties", () => {
  const rows = [
    application("a-width"),
    application("b-depth", { propertySet: "Pset_Local", name: "Depth" }),
    application("a-height", { name: "Height" }),
    application("a-width-window", { entity: "IfcWindow" })
  ];
  const groups = model.build(project(rows));
  assert.deepEqual(Array.from(groups, group => [group.propertySet, group.name]), [
    ["Pset_Test", "Width"], ["Pset_Test", "Height"], ["Pset_Local", "Depth"]
  ]);
  assert.equal(new Set(Array.from(groups, group => group.familyId)).size, 3);
  assert.deepEqual(ids(groups[0].applications), ["a-width", "a-width-window"]);
});

test("matching local combinations merge visually across keys while every actual central standard survives", () => {
  const a = application("a", { key: "source-a", override: "LOCAL", type: "Length", source: "A" });
  const b = application("b", { key: "source-b", entity: "IfcWindow", override: "LOCAL", type: "Real", source: "B" });
  const groups = model.build(project([a, b], { "source-a": "BASE_A", "source-b": "BASE_B" }));
  assert.deepEqual(Array.from(groups, group => [group.parameter, group.isStandard]), [
    ["BASE_A", true], ["BASE_B", true], ["LOCAL", false]
  ]);
  assert.deepEqual(Array.from(groups[0].baseKeys), ["source-a"]);
  assert.deepEqual(Array.from(groups[1].baseKeys), ["source-b"]);
  assert.equal(groups[0].applications.length, 0);
  assert.equal(groups[0].allApplications.length, 0);
  assert.equal(groups[0].sourceKeys.length, 0);
  assert.equal(groups[0].representative, a);
  assert.deepEqual(Array.from(groups[2].sourceKeys), ["source-a", "source-b"]);
  assert.deepEqual(ids(groups[2].allApplications), ["a", "b"]);
  assert.deepEqual(Array.from(groups[2].allApplications, row => row.type), ["Length", "Real"]);
  assert.deepEqual(Array.from(groups[2].allApplications, row => row.source), ["A", "B"]);
});

test("one combination may be a standard for one key and a local value for another", () => {
  const rows = [
    application("a-base", { key: "a" }),
    application("a-local", { key: "a", entity: "IfcWall", override: "OTHER" }),
    application("b-base", { key: "b", entity: "IfcWindow" })
  ];
  const groups = model.build(project(rows, { a: "BASE", b: "OTHER" }));
  assert.equal(groups.length, 2);
  assert.equal(groups[1].isStandard, true);
  assert.deepEqual(Array.from(groups[1].baseKeys), ["b"]);
  assert.deepEqual(Array.from(groups[1].sourceKeys), ["a", "b"]);
  assert.deepEqual(ids(groups[1].applications), ["a-local", "b-base"]);
});

test("an all-local family retains a context-only standard anchor with a real representative", () => {
  const local = application("local", { override: "LOCAL" });
  const groups = model.build(project([local]));
  assert.equal(groups.length, 2);
  assert.equal(groups[0].parameter, "BASE");
  assert.equal(groups[0].isStandard, true);
  assert.equal(groups[0].representative, local);
  assert.deepEqual(ids(groups[0].applications), []);
  assert.deepEqual(ids(groups[0].allApplications), []);
  assert.deepEqual(ids(groups[0].familyApplications), ["local"]);
});

test("implicit IFC-name mappings remain distinct from explicit missing mappings, including a mixed key", () => {
  const implicit = application("implicit", { implicitRevit: true });
  const missing = application("pending", { entity: "IfcWindow" });
  const groups = model.build(project([implicit, missing], { width: "" }));
  assert.equal(groups.length, 2);
  assert.deepEqual(Array.from(groups, group => [group.parameterKind, group.parameter, group.isStandard]), [
    ["implicit", "", true], ["missing", "", true]
  ]);
  assert.notEqual(groups[0].id, groups[1].id);
  assert.deepEqual(Array.from(groups[0].baseKeys), ["width"]);
  assert.deepEqual(Array.from(groups[1].baseKeys), ["width"]);
  assert.deepEqual(ids(groups[0].applications), ["implicit"]);
  assert.deepEqual(ids(groups[1].applications), ["pending"]);
});

test("an implicit empty baseline remains as context after its application gets a named local value", () => {
  const local = application("local", { override: "LOCAL", implicitRevit: true });
  const groups = model.build(project([local], { width: "" }));
  assert.deepEqual(Array.from(groups, group => [group.parameterKind, group.parameter]), [["implicit", ""], ["named", "LOCAL"]]);
  assert.equal(groups[0].applications.length, 0);
  assert.equal(groups[1].isStandard, false);
});

test("filtering preserves full family context and stable IDs without leaking hidden applications into actions", () => {
  const rows = [
    application("base"),
    application("local", { entity: "IfcWindow", override: "LOCAL" }),
    application("other-local", { entity: "IfcWall", override: "HIDDEN" }),
    application("other-family", { propertySet: "Pset_Other" })
  ];
  const data = project(rows);
  const full = model.build(data);
  const groups = model.build(data, { visibleIds: new Set(["local"]) });
  assert.deepEqual(Array.from(groups, group => group.parameter), ["BASE", "LOCAL"]);
  assert.deepEqual(ids(groups[0].applications), []);
  assert.deepEqual(ids(groups[0].allApplications), ["base"]);
  assert.deepEqual(ids(groups[1].applications), ["local"]);
  assert.deepEqual(ids(groups[1].familyApplications), ["base", "local", "other-local"]);
  assert.equal(groups[1].id, full.find(group => group.parameter === "LOCAL").id);
  assert.equal(model.build(data, { visibleIds: [] }).length, 0);
  assert.equal(model.build(data, { visibleIds: ["unknown"] }).length, 0);
});

test("duplicate entity applications, datatypes, activity and source identities are never discarded", () => {
  const a = application("duplicate-a", { key: "a", sourceIndex: 0 });
  const b = application("duplicate-b", { key: "b", type: "Real", active: false, sourceIndex: 1 });
  const groups = model.build(project([a, b], { a: "BASE", b: "BASE" }));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].applications.length, 2);
  assert.equal(groups[0].applications[0], a);
  assert.equal(groups[0].applications[1], b);
  assert.deepEqual(Array.from(groups[0].baseKeys), ["a", "b"]);
  assert.deepEqual(Array.from(groups[0].sourceKeys), ["a", "b"]);
  assert.deepEqual(Array.from(groups[0].applications, row => [row.entity, row.type, row.active, row.sourceIndex]), [
    ["IfcDoor", "Length", true, 0], ["IfcDoor", "Real", false, 1]
  ]);
});

test("identities preserve exact names, case and whitespace rather than normalizing separate combinations", () => {
  const rows = [
    application("normal"),
    application("case", { override: "base" }),
    application("space", { override: " BASE" }),
    application("lower-name", { name: "width" }),
    application("lower-set", { propertySet: "pset_test" })
  ];
  const groups = model.build(project(rows));
  assert.equal(groups.length, 5);
  assert.equal(new Set(Array.from(groups, group => group.id)).size, 5);
  assert.equal(groups.find(group => group.applications.some(row => row.id === "space")).parameter, " BASE");
});

test("the adapter parameter callback is used with the original project and an explicit empty override stays missing", () => {
  const rows = [application("base"), application("empty", { entity: "IfcWindow", override: "" })];
  const data = project(rows);
  let calls = 0;
  const groups = model.build(data, { parameterOf(actualProject, row) {
    assert.equal(actualProject, data);
    calls += 1;
    return files.parameterOf(actualProject, row);
  } });
  assert.equal(calls, 2);
  assert.deepEqual(Array.from(groups, group => [group.parameterKind, group.parameter]), [["named", "BASE"], ["missing", ""]]);
  assert.deepEqual(ids(groups[1].applications), ["empty"]);
});

test("build does not mutate frozen project records, standards, metadata or visibility", () => {
  const a = Object.freeze(application("base"));
  const b = Object.freeze(application("local", { entity: "IfcWindow", override: "LOCAL" }));
  const data = Object.freeze({
    rows: Object.freeze([a, b]), standards: Object.freeze({ width: "BASE" }),
    sourceData: Object.freeze({ custom: "retain" })
  });
  const visibleIds = Object.freeze(["local"]);
  const before = JSON.stringify(data);
  const groups = model.build(data, { visibleIds });
  assert.equal(JSON.stringify(data), before);
  assert.deepEqual(visibleIds, ["local"]);
  assert.equal(groups[1].applications[0], b);
  assert.equal(groups[1].familyApplications[0], a);
});

test("adapter save/reopen preserves named combination membership across imported source identities", () => {
  const raw = {
    version: 1,
    headers: ["Revit_parameter", "IFC_parameter", "Y/N", "Export_tabblad", "Data_type", "Uniform_id", "Uniform_revit", "IfcDoor", "IfcWindow"],
    rows: [
      { Revit_parameter: "BASE", IFC_parameter: "Width", "Y/N": "x", Export_tabblad: "Pset_Test", Data_type: "Length", Uniform_id: "source-a", Uniform_revit: "BASE", IfcDoor: "x" },
      { Revit_parameter: "LOCAL", IFC_parameter: "Width", "Y/N": "x", Export_tabblad: "Pset_Test", Data_type: "Real", Uniform_id: "source-b", Uniform_revit: "BASE", IfcWindow: "x" }
    ]
  };
  const opened = files.open(JSON.stringify(raw), "project.json");
  const shape = data => plain(model.build(data, { parameterOf: files.parameterOf }).map(group => ({
    id: group.id, parameter: group.parameter, kind: group.parameterKind, baseKeys: group.baseKeys,
    sourceKeys: group.sourceKeys, cells: group.applications.map(row => [row.entity, row.type, row.active])
  })));
  assert.deepEqual(shape(files.open(files.save(opened), "saved.json")), shape(opened));
});

test("an empty project has no synthetic properties or anchors", () => {
  assert.equal(model.build({ rows: [], standards: {} }).length, 0);
});

test("changeParameter compares each selected application with its own central standard", () => {
  const a = application("a", { key: "source-a", override: "LOCAL_A" });
  const b = application("b", { key: "source-b", override: "LOCAL_B", entity: "IfcWindow" });
  const unselected = application("untouched", { key: "source-c", override: "X".repeat(501) });
  const data = {
    ...project([a, b, unselected], { "source-a": "BASE", "source-b": "OTHER", "source-c": "C" }),
    sourceData: { libraryImports: [{ id: "library", version: "1" }], rows: [{ Custom_note: "retain" }] },
    workspaceExtension: { keep: true }
  };
  const before = JSON.stringify(data);
  const changed = model.changeParameter(data, ["a", "b"], " BASE ");
  assert.notEqual(changed, data);
  assert.notEqual(changed.rows, data.rows);
  assert.notEqual(changed.rows[0], a);
  assert.notEqual(changed.rows[1], b);
  assert.equal(changed.rows[2], unselected);
  assert.equal(changed.rows[0].override, null);
  assert.equal(changed.rows[1].override, "BASE");
  assert.deepEqual(Array.from(changed.rows.slice(0, 2), row => files.parameterOf(changed, row)), ["BASE", "BASE"]);
  assert.equal(changed.standards, data.standards);
  assert.equal(changed.sourceData, data.sourceData);
  assert.equal(changed.workspaceExtension, data.workspaceExtension);
  assert.equal(JSON.stringify(data), before);
});

test("reset only clears overrides while preserving implicit, pending and source metadata", () => {
  const implicit = application("implicit", { override: "LOCAL", implicitRevit: true, sourceIndex: 3, classification: "Class A" });
  const pending = application("pending", { override: "LOCAL", entity: "IfcWindow", implicitRevit: false, sourceIndex: 4 });
  const data = project([implicit, pending], { width: "" });
  const reset = model.changeParameter(data, new Set(["implicit", "pending"]), null);
  assert.deepEqual(Array.from(reset.rows, row => row.override), [null, null]);
  assert.deepEqual(Array.from(reset.rows, row => [row.implicitRevit, row.sourceIndex]), [[true, 3], [false, 4]]);
  assert.equal(reset.rows[0].classification, "Class A");
  assert.equal(reset.standards, data.standards);
  assert.deepEqual(Array.from(model.build(reset), group => group.parameterKind), ["implicit", "missing"]);
  assert.equal(implicit.override, "LOCAL");
  assert.equal(pending.override, "LOCAL");
});

test("empty and unknown selections reject atomically without changing any project record", () => {
  const row = Object.freeze(application("known", { override: "ORIGINAL" }));
  const data = Object.freeze({ rows: Object.freeze([row]), standards: Object.freeze({ width: "BASE" }) });
  for (const selection of [[], ["unknown"], ["known", "unknown"], undefined, "known"]) {
    const before = JSON.stringify(data);
    assert.throws(() => model.changeParameter(data, selection, "NEW"), /bestaande toepassingen/);
    assert.equal(JSON.stringify(data), before);
    assert.equal(data.rows[0], row);
  }
});

test("invalid replacement parameters reject atomically while old long values can remain unchanged", () => {
  const data = project([application("selected"), application("old-long", { override: "X".repeat(501) })]);
  const before = JSON.stringify(data);
  for (const value of ["", "   ", "A\tB", "A\nB", "A\rB", "X".repeat(501), undefined, 123]) {
    assert.throws(() => model.changeParameter(data, ["selected"], value), /500 tekens/);
    assert.equal(JSON.stringify(data), before);
  }
  const valid = model.changeParameter(data, ["selected"], "X".repeat(500));
  assert.equal(valid.rows[0].override.length, 500);
  assert.equal(valid.rows[1], data.rows[1]);
  assert.equal(valid.rows[1].override.length, 501);
});

test("changed and reset multi-key mappings survive adapter save/open with central and source records intact", () => {
  const raw = {
    version: 1, libraryImports: [{ id: "source-library", version: "2", library: { license: "MIT" } }],
    headers: ["Revit_parameter", "IFC_parameter", "Y/N", "Export_tabblad", "Data_type", "Uniform_id", "Uniform_revit", "Custom_note", "IfcDoor", "IfcWindow"],
    rows: [
      { Revit_parameter: "LOCAL_A", IFC_parameter: "Width", "Y/N": "x", Export_tabblad: "Pset_Test", Data_type: "Length", Uniform_id: "source-a", Uniform_revit: "BASE", Custom_note: "A", IfcDoor: "x" },
      { Revit_parameter: "LOCAL_B", IFC_parameter: "Width", "Y/N": "x", Export_tabblad: "Pset_Test", Data_type: "Real", Uniform_id: "source-b", Uniform_revit: "OTHER", Custom_note: "B", IfcWindow: "x" }
    ]
  };
  const opened = files.open(JSON.stringify(raw), "project.json");
  const changed = model.changeParameter(opened, ids(opened.rows), "BASE");
  const saved = files.open(files.save(changed), "changed.json");
  const byEntity = data => Object.fromEntries(Array.from(data.rows, row => [row.entity, files.parameterOf(data, row)]));
  assert.deepEqual(byEntity(saved), { IfcDoor: "BASE", IfcWindow: "BASE" });
  assert.equal(saved.standards["udps:source-a"], "BASE");
  assert.equal(saved.standards["udps:source-b"], "OTHER");
  const reset = model.changeParameter(saved, ids(saved.rows), null);
  const restored = files.open(files.save(reset), "reset.json");
  assert.deepEqual(byEntity(restored), { IfcDoor: "BASE", IfcWindow: "OTHER" });
  assert.deepEqual(plain(restored.sourceData.libraryImports), raw.libraryImports);
  assert.deepEqual(Array.from(restored.sourceData.rows, row => row.Custom_note), ["A", "B"]);
  assert.equal(opened.rows[0].override, "LOCAL_A");
  assert.equal(opened.rows[1].override, "LOCAL_B");
});


function nextId(prefix = "created") {
  let index = 0;
  return () => `${prefix}-${++index}`;
}

function groupFor(data, parameter) {
  return model.build(data).find(group => group.parameter === parameter);
}

test("a new parameter creates its own all-unchecked subrow without moving existing applications", () => {
  const original = [application("door"), application("window", { entity: "IfcWindow" })];
  const data = project(original);
  const before = JSON.stringify(data);
  const created = model.createCombination(data, groupFor(data, "BASE").id, " LOCAL ", { createId: nextId() });
  const local = groupFor(created, "LOCAL");
  assert.equal(local.isStandard, false);
  assert.deepEqual(ids(local.applications), ["created-1", "created-2"]);
  assert.deepEqual(Array.from(local.applications, row => [row.entity, row.active]), [["IfcDoor", false], ["IfcWindow", false]]);
  assert.deepEqual(ids(groupFor(created, "BASE").applications), ["door", "window"]);
  assert.equal(created.rows[0], original[0]);
  assert.equal(created.rows[1], original[1]);
  assert.equal(created.standards, data.standards);
  assert.equal(JSON.stringify(data), before);
});

test("creating more subrows deduplicates variant templates while preserving source and datatype contexts", () => {
  const a = application("a", { key: "a", sourceIndex: 0, source: "Source A" });
  const variant = { ...a, id: "variant", override: "OLD", active: false, implicitRevit: true };
  const b = application("b", { key: "b", sourceIndex: 1, source: "Source B", type: "Real" });
  const other = application("other", { name: "Height" });
  const data = project([a, variant, b, other], { a: "BASE", b: "OTHER", width: "BASE" });
  const created = model.createCombination(data, groupFor(data, "OLD").id, "NEW", { createId: nextId() });
  const rows = groupFor(created, "NEW").applications;
  assert.equal(rows.length, 2);
  assert.deepEqual(Array.from(rows, row => [row.key, row.sourceIndex, row.type, row.source, row.active]), [
    ["a", 0, "Length", "Source A", false], ["b", 1, "Real", "Source B", false]
  ]);
  assert.equal(created.rows.length, data.rows.length + 2);
  assert.equal(created.rows[3], other);
});

test("activating an absent cell copies that entity without reassigning the existing parameter", () => {
  const door = application("door", { override: "LOCAL" });
  const window = application("window", { entity: "IfcWindow", sourceIndex: 3, source: "Library", classification: "Window" });
  const data = project([door, window]);
  const before = JSON.stringify(data);
  const localId = groupFor(data, "LOCAL").id;
  const changed = model.activateCombination(data, localId, "IfcWindow", { createId: nextId("added") });
  assert.equal(changed.rows[0], door);
  assert.equal(changed.rows[1], window);
  assert.deepEqual(ids(groupFor(changed, "BASE").applications), ["window"]);
  const added = changed.rows.find(row => row.id === "added-1");
  assert.deepEqual(plain(added), { ...window, id: "added-1", override: "LOCAL", implicitRevit: false, active: true });
  assert.deepEqual(ids(groupFor(changed, "LOCAL").applications), ["door", "added-1"]);
  assert.equal(JSON.stringify(data), before);
  assert.equal(model.activateCombination(changed, localId, "IfcWindow", { createId() { throw new Error("must not create"); } }), changed);
});

test("activating standard, implicit and missing cells retains each target mapping meaning", () => {
  for (const [standard, implicit, expectedKind] of [["BASE", false, "named"], ["", true, "implicit"], ["", false, "missing"]]) {
    const data = project([application("local", { override: "LOCAL", implicitRevit: implicit })], { width: standard });
    const target = model.build(data).find(group => group.parameterKind === expectedKind);
    const changed = model.activateCombination(data, target.id, "IfcDoor", { createId: nextId() });
    const added = changed.rows[1];
    assert.equal(files.parameterOf(changed, added), standard);
    assert.equal(added.implicitRevit, implicit);
    assert.equal(added.active, true);
    assert.equal(groupFor(changed, "LOCAL").applications[0].id, "local");
  }
});

test("switching off the last checkbox keeps an independent subrow and its identity", () => {
  const data = project([application("door")]);
  const created = model.createCombination(data, groupFor(data, "BASE").id, "LOCAL", { createId: nextId() });
  const row = groupFor(created, "LOCAL").applications[0];
  row.active = true;
  const id = groupFor(created, "LOCAL").id;
  row.active = false;
  const local = model.build(created).find(group => group.id === id);
  assert.equal(local.applications.length, 1);
  assert.equal(local.applications[0].id, "created-1");
  assert.equal(local.applications[0].active, false);
  assert.equal(groupFor(created, "BASE").applications[0].active, true);
});

test("all-unchecked created subrows survive Studio JSON roundtrips with source and stable IDs", () => {
  const raw = {
    version: 1, source: "Source workbook", custom: { keep: true },
    headers: ["Revit_parameter", "IFC_parameter", "Y/N", "Export_tabblad", "Data_type", "Uniform_id", "Uniform_revit", "Source_uri", "Custom_note", "IfcDoor", "IfcWindow"],
    rows: [{ Revit_parameter: "BASE", IFC_parameter: "Width", "Y/N": "x", Export_tabblad: "Pset_Test", Data_type: "Length", Uniform_id: "source-a", Uniform_revit: "BASE", Source_uri: "urn:source:a", Custom_note: "keep", IfcDoor: "x", IfcWindow: "x" }]
  };
  const opened = files.open(JSON.stringify(raw), "source.json");
  opened.studioContext = { schema: 1, bookId: "book", basisVersion: null, baseProject: null };
  const created = model.createCombination(opened, groupFor(opened, "BASE").id, "LOCAL", { createId: nextId() });
  for (let count = 0, restored = created; count < 2; count++) {
    restored = files.open(files.save(restored), "saved.json");
    const local = groupFor(restored, "LOCAL");
    assert.deepEqual(ids(local.applications), ["created-1", "created-2"]);
    assert.ok(local.applications.every(row => row.active === false));
    assert.equal(groupFor(restored, "BASE").applications.length, 2);
    assert.ok(groupFor(restored, "BASE").applications.every(row => row.active));
    assert.ok(restored.sourceData.rows.every(row => row.Source_uri === "urn:source:a" && row.Custom_note === "keep"));
    assert.deepEqual(plain(restored.sourceData.custom), raw.custom);
    assert.equal(files.exportText(restored).includes("LOCAL"), false);
  }
});

test("invalid and duplicate subrows reject atomically and invalid target entities cannot create cells", () => {
  const data = project([application("door"), application("local", { override: "LOCAL", entity: "IfcWindow" })]);
  const id = groupFor(data, "BASE").id;
  const before = JSON.stringify(data);
  for (const parameter of ["", "  ", "A\tB", "A\nB", "X".repeat(501), undefined, 7, " BASE ", "LOCAL"]) {
    assert.throws(() => model.createCombination(data, id, parameter, { createId: nextId() }), /Revit-parameter/);
    assert.equal(JSON.stringify(data), before);
  }
  assert.throws(() => model.createCombination(data, "unknown", "NEW", { createId: nextId() }), /bestaat niet meer/);
  assert.throws(() => model.activateCombination(data, id, "IfcWall", { createId: nextId() }), /IFC-entiteit/);
  assert.throws(() => model.activateCombination(data, "unknown", "IfcDoor", { createId: nextId() }), /bestaat niet meer/);
  assert.equal(JSON.stringify(data), before);
});

test("colliding or invalid generated identities reject without partially adding applications", () => {
  const data = project([application("door"), application("window", { entity: "IfcWindow" })]);
  const id = groupFor(data, "BASE").id;
  const before = JSON.stringify(data);
  for (const createId of [() => "door", () => "same", () => "", () => 1]) {
    assert.throws(() => model.createCombination(data, id, "LOCAL", { createId }), /identiteit/);
    assert.equal(JSON.stringify(data), before);
  }
});

test("new and activated subrows work with frozen input without mutating source records", () => {
  const rows = Object.freeze([Object.freeze(application("door", { override: "LOCAL" })), Object.freeze(application("window", { entity: "IfcWindow" }))]);
  const data = Object.freeze({ rows, standards: Object.freeze({ width: "BASE" }), sourceData: Object.freeze({ retained: true }) });
  const created = model.createCombination(data, groupFor(data, "BASE").id, "NEW", { createId: nextId() });
  const activated = model.activateCombination(data, groupFor(data, "LOCAL").id, "IfcWindow", { createId: nextId() });
  assert.equal(created.sourceData, data.sourceData);
  assert.equal(activated.sourceData, data.sourceData);
  assert.equal(created.rows[0], data.rows[0]);
  assert.equal(activated.rows[1], data.rows[1]);
  assert.equal(data.rows.length, 2);
  assert.equal(data.rows[0].override, "LOCAL");
});


test("activating an absent cell can restrict templates to the selected source context", () => {
  const data = project([
    application("local", { key: "a", override: "LOCAL" }),
    application("source-a-window", { key: "a", entity: "IfcWindow", sourceIndex: 0, source: "A" }),
    application("source-b-window", { key: "b", entity: "IfcWindow", sourceIndex: 1, source: "B" })
  ], { a: "BASE", b: "OTHER" });
  const groupId = groupFor(data, "LOCAL").id;
  const changed = model.activateCombination(data, groupId, "IfcWindow", { createId: nextId(), templateIds: ["source-a-window"] });
  const local = groupFor(changed, "LOCAL");
  assert.deepEqual(ids(local.applications), ["local", "created-1"]);
  assert.equal(local.applications[1].source, "A");
  assert.equal(local.applications[1].key, "a");
  assert.deepEqual(ids(groupFor(changed, "OTHER").applications), ["source-b-window"]);
  assert.throws(() => model.activateCombination(data, groupId, "IfcWindow", { createId: nextId(), templateIds: [] }), /IFC-entiteit/);
});

test("new named subrows preserve an implicit baseline without introducing a missing baseline", () => {
  const data = project([application("implicit", { implicitRevit: true })], { width: "" });
  const changed = model.createCombination(data, model.build(data)[0].id, "LOCAL", { createId: nextId() });
  assert.deepEqual(Array.from(model.build(changed), group => [group.parameterKind, group.parameter]), [["implicit", ""], ["named", "LOCAL"]]);
  assert.equal(changed.rows[1].implicitRevit, true);
});

test("adding subrows after save/reopen grows linearly without duplicating one source context", () => {
  const raw = {
    version: 1,
    headers: ["Revit_parameter", "IFC_parameter", "Y/N", "Export_tabblad", "Data_type", "Uniform_id", "Uniform_revit", "Custom_note", "IfcDoor"],
    rows: [{ Revit_parameter: "BASE", IFC_parameter: "Width", "Y/N": "x", Export_tabblad: "Pset_Test", Data_type: "Length", Uniform_id: "source-a", Uniform_revit: "BASE", Custom_note: "same original source", IfcDoor: "x" }]
  };
  let data = files.open(JSON.stringify(raw), "source.json");
  data.studioContext = { schema: 1, bookId: "book", basisVersion: null, baseProject: null };
  const createId = nextId();
  for (const [index, parameter] of ["LOCAL", "NEXT", "THIRD"].entries()) {
    data = model.createCombination(data, groupFor(data, "BASE").id, parameter, { createId });
    assert.equal(groupFor(data, parameter).applications.length, 1);
    assert.equal(data.rows.length, index + 2);
    data = files.open(files.save(data), "saved.json");
    assert.equal(data.rows.length, index + 2);
    assert.ok(model.build(data).every(group => group.applications.length === 1));
  }
  data.rows.forEach(row => { row.active = files.parameterOf(data, row) === "THIRD"; });
  const exported = files.exportText(data);
  assert.equal(exported.split("\r\n").filter(line => line === "\tWidth\tLength\tTHIRD").length, 1);
});

test("raw source evidence distinguishes genuine contexts while variant projection columns do not", () => {
  const common = { Uniform_id: "shared", Source_uri: "urn:source:shared", Custom_note: "A", Revit_parameter: "BASE", "Y/N": "x", IfcDoor: "x" };
  const data = project([
    application("a", { sourceIndex: 0 }),
    application("a-variant", { sourceIndex: 1, override: "OLD", active: false }),
    application("b", { sourceIndex: 2 }),
    application("missing-evidence", { sourceIndex: 3 })
  ]);
  data.sourceData = { rows: [common, { ...common, Revit_parameter: "OLD", "Y/N": "", Studio_application_ids: '{"IfcDoor":"a-variant"}' }, { ...common, Custom_note: "B" }] };
  const changed = model.createCombination(data, groupFor(data, "BASE").id, "NEW", { createId: nextId() });
  const rows = groupFor(changed, "NEW").applications;
  assert.equal(rows.length, 3);
  assert.deepEqual(Array.from(rows, row => row.sourceIndex), [0, 2, 3]);
});

test("deduplication retains differing IDS and library evidence and unknown source indices", () => {
  for (const [field, a, b] of [
    ["IDS_requirements", '[{"documentId":"A","requirementId":"r1"}]', '[{"documentId":"A","requirementId":"r2"}]'],
    ["Source_dictionary", "urn:udps:library:A", "urn:udps:library:B"],
    ["Source_version", "1", "2"]
  ]) {
    const data = project([application("a", { sourceIndex: 0 }), application("b", { sourceIndex: 1 }), application("unknown-a", { sourceIndex: 2 }), application("unknown-b", { sourceIndex: 3 })]);
    data.sourceData = { rows: [{ [field]: a }, { [field]: b }] };
    const changed = model.createCombination(data, groupFor(data, "BASE").id, "NEW", { createId: nextId() });
    assert.deepEqual(Array.from(groupFor(changed, "NEW").applications, row => row.sourceIndex), [0, 1, 2, 3]);
  }
});
