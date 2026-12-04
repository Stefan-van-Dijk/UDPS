const UDPSMappingRows = (() => {
  const text = value => value == null ? "" : String(value);
  const parameterKind = (parameter, row) => parameter.trim() ? "named" : row.implicitRevit ? "implicit" : "missing";
  const familyId = (propertySet, name) => JSON.stringify([propertySet, name]);
  const mappingId = (propertySet, name, kind, parameter) => JSON.stringify([propertySet, name, kind, parameter]);
  const defaultParameterOf = (project, row) => row.override ?? project.standards?.[row.key] ?? "";

  function build(project, { visibleIds, parameterOf = defaultParameterOf } = {}) {
    const visible = visibleIds === undefined ? null : new Set(visibleIds);
    const sections = new Map();

    for (const row of project.rows) {
      const propertySet = text(row.propertySet);
      const name = text(row.name);
      const id = familyId(propertySet, name);
      if (!sections.has(propertySet)) sections.set(propertySet, new Map());
      const families = sections.get(propertySet);
      if (!families.has(id)) families.set(id, {
        id, propertySet, name, applications: [], combinations: new Map(), standards: new Map()
      });
      const family = families.get(id);
      family.applications.push(row);

      const parameter = text(parameterOf(project, row));
      const kind = parameterKind(parameter, row);
      const combinationId = mappingId(propertySet, name, kind, parameter);
      if (!family.combinations.has(combinationId)) family.combinations.set(combinationId, {
        id: combinationId, parameter, parameterKind: kind, applications: []
      });
      family.combinations.get(combinationId).applications.push(row);

      // The blank standard still has per-application semantics: implicit IFC name or pending mapping.
      const standard = text(project.standards?.[row.key]);
      const standardKind = parameterKind(standard, row);
      const standardId = mappingId(propertySet, name, standardKind, standard);
      if (!family.standards.has(standardId)) family.standards.set(standardId, {
        id: standardId, parameter: standard, parameterKind: standardKind, keys: new Set(), representative: row
      });
      const baseline = family.standards.get(standardId);
      baseline.keys.add(row.key);
      if (!visible || visible.has(row.id)) baseline.visibleRepresentative ||= row;
    }

    const groups = [];
    for (const families of sections.values()) {
      for (const family of families.values()) {
        const visibleFamily = family.applications.filter(row => !visible || visible.has(row.id));
        if (!visibleFamily.length) continue;

        // Standards are stable context, even when only a local combination matches the current filter.
        const orderedIds = new Set([...family.standards.keys(), ...family.combinations.keys()]);
        for (const id of orderedIds) {
          const combination = family.combinations.get(id);
          const standard = family.standards.get(id);
          const allApplications = combination?.applications || [];
          const applications = allApplications.filter(row => !visible || visible.has(row.id));
          if (!standard && !applications.length) continue;
          const baseKeys = standard ? [...standard.keys] : [];
          const representative = applications[0] || allApplications[0] ||
            standard?.visibleRepresentative || standard?.representative || visibleFamily[0];
          groups.push({
            id,
            familyId: family.id,
            propertySet: family.propertySet,
            name: family.name,
            parameter: (combination || standard).parameter,
            parameterKind: (combination || standard).parameterKind,
            isStandard: Boolean(standard),
            baseKeys,
            sourceKeys: [...new Set(allApplications.map(row => row.key))],
            applications,
            allApplications,
            familyApplications: family.applications,
            representative
          });
        }
      }
    }
    return groups;
  }

  function changeParameter(project, ids, parameter) {
    const selectionError = () => new Error("Kies één of meer bestaande toepassingen.");
    if (!ids || typeof ids === "string" || typeof ids[Symbol.iterator] !== "function") throw selectionError();
    const selected = new Set(ids);
    const existingIds = new Set(project.rows.map(row => row.id));
    if (!selected.size || [...selected].some(id => !existingIds.has(id))) throw selectionError();
    if (parameter !== null && (typeof parameter !== "string" || !parameter.trim() ||
        parameter.length > 500 || /[\t\r\n]/.test(parameter))) {
      throw new Error("Vul een Revit-parameter van maximaal 500 tekens in, zonder tabs of regeleinden.");
    }
    const value = parameter === null ? null : parameter.trim();
    const rows = project.rows.map(row => selected.has(row.id) ? {
      ...row,
      override: value === null || value === text(project.standards?.[row.key]) ? null : value
    } : row);
    return { ...project, rows };
  }

  // Save/open may split one source row across several parameter/export variants.
  // Its address changes, while original source evidence and application fields do not.
  const projectedColumns = new Set(["Revit_parameter", "IFC_parameter", "Y/N", "Export_tabblad", "Data_type", "Mapping_pending", "Uniform_name", "Uniform_revit", "Uniform_property", "Uniform_propertyset", "Uniform_datatype", "Classification", "Studio_application_ids"]);
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
    return value;
  }

  function uniqueTemplates(project, rows) {
    const templates = new Map();
    for (const row of rows) {
      const metadata = Object.fromEntries(Object.keys(row).sort()
        .filter(key => !["id", "override", "active", "implicitRevit"].includes(key))
        .map(key => [key, row[key]]));
      const original = Number.isInteger(row.sourceIndex) ? project.sourceData?.rows?.[row.sourceIndex] : undefined;
      let evidence = null;
      if (original && typeof original === "object" && !Array.isArray(original)) {
        delete metadata.sourceIndex;
        evidence = Object.fromEntries(Object.entries(original).filter(([key]) =>
          !projectedColumns.has(key) && !(key.startsWith("Ifc") && !key.includes("_"))));
      }
      const key = JSON.stringify(canonical([metadata, evidence]));
      if (!templates.has(key)) templates.set(key, row);
    }
    return [...templates.values()];
  }

  function appendCombination(project, group, templates, active, createId) {
    const usedIds = new Set(project.rows.map(row => row.id));
    const rows = uniqueTemplates(project, templates).map(template => {
      const id = createId();
      if (typeof id !== "string" || !id || id.length > 500 || usedIds.has(id)) {
        throw new Error("De nieuwe regel heeft geen unieke, geldige identiteit.");
      }
      usedIds.add(id);
      return {
        ...template, id, active,
        override: group.parameter === text(project.standards?.[template.key]) ? null : group.parameter,
        implicitRevit: group.parameterKind === "named" ? Boolean(template.implicitRevit) : group.parameterKind === "implicit"
      };
    });
    return { ...project, rows: [...project.rows, ...rows] };
  }

  function createCombination(project, groupId, parameter, { createId = () => `own-${crypto.randomUUID()}` } = {}) {
    const groups = build(project);
    const group = groups.find(item => item.id === groupId);
    if (!group) throw new Error("Deze regel bestaat niet meer. Open de tabel opnieuw.");
    if (typeof parameter !== "string" || !parameter.trim() || parameter.length > 500 || /[\t\r\n]/.test(parameter)) {
      throw new Error("Vul een Revit-parameter van maximaal 500 tekens in, zonder tabs of regeleinden.");
    }
    const value = parameter.trim();
    const id = mappingId(group.propertySet, group.name, "named", value);
    if (groups.some(item => item.id === id)) throw new Error("Deze Revit-parameter heeft al een regel bij deze IFC-eigenschap.");
    return appendCombination(project, { parameter: value, parameterKind: "named" }, group.familyApplications, false, createId);
  }

  function activateCombination(project, groupId, entity, { createId = () => `own-${crypto.randomUUID()}`, templateIds } = {}) {
    const group = build(project).find(item => item.id === groupId);
    if (!group) throw new Error("Deze regel bestaat niet meer. Open de tabel opnieuw.");
    if (group.allApplications.some(row => row.entity === entity)) return project;
    const selected = templateIds === undefined ? null : new Set(templateIds);
    const templates = group.familyApplications.filter(row => row.entity === entity && (!selected || selected.has(row.id)));
    if (!templates.length) throw new Error("Deze IFC-entiteit komt niet voor bij deze eigenschap.");
    return appendCombination(project, group, templates, true, createId);
  }

  return { build, changeParameter, createCombination, activateCombination };
})();
