/**
 * Minimal local stand-in for @deepseek-ai/dsh-tools defineTool:
 * compiles the author-facing schema DSL used by tools.js into plain JSON Schema,
 * so the bundle needs no runtime import of DSH packages.
 */
function copyAnnotations(src, dst) {
  if (src.description !== undefined) dst.description = src.description;
  if (src.title !== undefined) dst.title = src.title;
  if (src.default !== undefined) dst.default = src.default;
  if (src.examples !== undefined) dst.examples = src.examples;
}

export function compileValue(spec) {
  if (Array.isArray(spec.oneOf)) return { oneOf: spec.oneOf.map(compileValue) };
  const out = {};
  copyAnnotations(spec, out);
  if (spec.type === 'json') { out.description = out.description || 'Any JSON value'; return out; }
  out.type = spec.type;
  if (spec.enum !== undefined) out.enum = spec.enum.slice();
  if (spec.const !== undefined) out.const = spec.const;
  if (spec.type === 'array') {
    if (spec.items !== undefined) out.items = compileValue(spec.items);
  }
  if (spec.type === 'object') {
    const { schema, required } = compileProperties(spec.properties || {});
    out.properties = schema;
    if (required.length > 0) out.required = required;
    out.additionalProperties = spec.additionalProperties === true;
  }
  return out;
}

export function compileProperties(props) {
  const schema = {};
  const required = [];
  for (const key of Object.keys(props)) {
    const spec = props[key] || {};
    schema[key] = compileValue(spec);
    if (spec.required === true) required.push(key);
  }
  return { schema, required };
}

export function compileParameters(params) {
  const { schema, required } = compileProperties(params || {});
  return required.length > 0 ? { type: 'object', properties: schema, required } : { type: 'object', properties: schema };
}

export function defineTool(options) {
  if (typeof options.name !== 'string' || options.name === '') throw new Error('defineTool: name is required');
  if (typeof options.description !== 'string' || options.description === '') throw new Error('defineTool(' + options.name + '): description is required');
  if (options.timeoutMs !== undefined && (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0)) {
    throw new Error('defineTool(' + options.name + '): timeoutMs must be a positive finite number');
  }
  const parameters = compileParameters(options.parameters);
  const outputSchema = compileValue(options.output.schema);
  const render = options.output.render;
  const tool = {
    name: options.name,
    description: options.description,
    parameters,
    output: {
      schema: outputSchema,
      render(args, value) { return render(args, value); },
    },
    async execute(args, exec) { return options.execute(args, exec); },
  };
  if (options.timeoutMs !== undefined) tool.timeoutMs = options.timeoutMs;
  if (options.guidance !== undefined) tool.guidance = options.guidance;
  if (options.deferLoading === true) tool.deferLoading = true;
  if (options.guidance !== undefined) tool.guidance = options.guidance;
  if (options.isConcurrencySafe) tool.isConcurrencySafe = (args) => options.isConcurrencySafe(args);
  return tool;
}
