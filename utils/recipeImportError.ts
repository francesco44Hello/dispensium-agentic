export type RecipeImportErrorCode =
  | 'invalid-url'
  | 'blocked-address'
  | 'too-many-redirects'
  | 'fetch-failed'
  | 'site-refused'
  | 'timed-out'
  | 'no-recipe'
  | 'too-large'
  | 'not-an-image';

export class RecipeImportError extends Error {
  code: RecipeImportErrorCode;
  // What happened, for the server log only (for example "status 403"). Never text from the page.
  detail?: string;

  constructor(code: RecipeImportErrorCode, detail?: string) {
    super(code);
    this.name = 'RecipeImportError';
    this.code = code;
    this.detail = detail;
  }
}

// HTTP status for each import failure. Every import route uses this one table.
export const RECIPE_IMPORT_STATUS: Record<RecipeImportErrorCode, number> = {
  'invalid-url': 400,
  'blocked-address': 400,
  'too-many-redirects': 502,
  'fetch-failed': 502,
  'site-refused': 502,
  'timed-out': 504,
  'no-recipe': 404,
  'too-large': 413,
  'not-an-image': 415,
};
