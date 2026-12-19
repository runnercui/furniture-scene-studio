// Resolve hook for loading the DX OS host's TypeScript modules with plain Node.
//
// The shipped runtime uses bundler-style extensionless relative imports
// (e.g. `./nodes/director3d/definition`). Node's ESM resolver requires an
// extension, so this hook retries the candidate extensions the bundler would use.
// Without it, importing any host module that reaches builtinCanvasNodes.ts fails
// with ERR_MODULE_NOT_FOUND.
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) throw error;
    if (/\.[a-z0-9]+$/i.test(specifier)) throw error;
    for (const suffix of ['.ts', '.tsx', '.mts', '.js', '/index.ts', '/index.js']) {
      try {
        return await nextResolve(specifier + suffix, context);
      } catch {
        // try the next candidate
      }
    }
    throw error;
  }
}
