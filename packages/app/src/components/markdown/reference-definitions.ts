import type { Definition, Nodes, Root } from "mdast";
import { serializeDefinition } from "./fence/split";

/** Repeat the first definition for each label in every independently rendered fragment. */
export function markdownReferenceDefinitions(tree: Root): string {
  const definitions = new Map<string, Definition>();
  function visit(node: Nodes) {
    if (node.type === "definition" && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    }
    if ("children" in node) node.children.forEach(visit);
  }
  visit(tree);
  return [...definitions.values()].map(serializeDefinition).join("\n");
}
