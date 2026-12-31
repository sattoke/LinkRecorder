// The popup and worker share the same compatibility matrix.
const documentFormats = ["plain", "markdown", "rich", "html"];
const dataFormats = [...documentFormats, "tsv", "csv", "json"];
const combinations = {
  trail: documentFormats,
  list: documentFormats,
  steps: documentFormats,
  bullets: documentFormats,
  tree: documentFormats,
  table: dataFormats,
  urls: dataFormats,
  custom: documentFormats,
};
function selection(structure, format) {
  if (!Object.hasOwn(combinations, structure)) structure = "trail";
  if (!combinations[structure].includes(format)) format = "markdown";
  return { structure, format };
}

const quickFormats = {
  quickMarkdown: ["trail", "markdown"],
  quickRich: ["trail", "rich"],
  quickSteps: ["steps", "rich"],
  quickUrls: ["urls", "plain"],
};
