import { dirname as pathDirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { camelCase, kebabCase, pascalCase, snakeCase, titleCase } from '@codama/nodes';
import nunjucks, { ConfigureOptions as NunJucksOptions } from 'nunjucks';

/** Renders the given documentation as a docblock, or as an empty string if there is none. */
export function jsDocblock(docs: string[] | string | undefined): string {
    const lines = getDocsLines(docs);
    if (lines.length <= 0) return '';
    if (lines.length === 1) return `/** ${lines[0]} */\n`;
    return `/**\n${lines.map(line => ` * ${line}`).join('\n')}\n */\n`;
}

/**
 * The lines of the given documentation, splitting items on line breaks. Comment
 * terminators are escaped, e.g. `src/**\/*.ts`, so that lines cannot end the docblock.
 */
export function getDocsLines(docs: string[] | string | undefined): string[] {
    if (docs === undefined) return [];
    const items = typeof docs === 'string' ? [docs] : docs;
    return items.flatMap(item =>
        item
            .replace(/\r?\n$/, '')
            .split(/\r?\n/)
            .map(line => line.replace(/\*\//g, '*\\/')),
    );
}

/**
 * Renders a string as a TypeScript string literal, escaping quotes, backslashes and line
 * breaks, so that values from the IDL, e.g. addresses, cannot end the literal.
 *
 * @example
 * ```ts
 * getStringLiteral("It's"); // "It's"
 * ```
 */
export function getStringLiteral(value: string): string {
    return JSON.stringify(value);
}

export const render = (template: string, context?: object, options?: NunJucksOptions): string => {
    // @ts-expect-error import.meta will be used in the right environment.
    const dirname = __ESM__ ? pathDirname(fileURLToPath(import.meta.url)) : __dirname;
    const templates = __TEST__ ? join(dirname, '..', '..', 'public', 'templates') : join(dirname, 'templates'); // Path to templates from bundled output file.
    const env = nunjucks.configure(templates, { autoescape: false, trimBlocks: true, ...options });
    env.addFilter('pascalCase', pascalCase);
    env.addFilter('camelCase', camelCase);
    env.addFilter('snakeCase', snakeCase);
    env.addFilter('kebabCase', kebabCase);
    env.addFilter('titleCase', titleCase);
    env.addFilter('jsDocblock', jsDocblock);
    env.addFilter('stringLiteral', getStringLiteral);
    return env.render(template, context);
};
