import {
    accountNode,
    definedTypeNode,
    numberTypeNode,
    programNode,
    structFieldTypeNode,
    structTypeNode,
} from '@codama/nodes';
import { visit } from '@codama/visitors-core';
import { expect, test } from 'vitest';

import { getRenderMapVisitor } from '../src';
import { jsDocblock } from '../src/utils';
import { renderMapContains } from './_setup';

test('it escapes comment terminators in docblocks', () => {
    expect(jsDocblock(['Glob such as src/**/*.ts'])).toBe('/** Glob such as src/**\\/*.ts */\n');
    expect(jsDocblock(['First */ line', 'Second */ line'])).toBe('/**\n * First *\\/ line\n * Second *\\/ line\n */\n');
});

test('it escapes comment terminators in defined type and struct field docs', async () => {
    // Given a defined type whose docs, and whose field docs, contain "*/".
    const node = definedTypeNode({
        docs: ['Glob such as src/**/*.ts'],
        name: 'rule',
        type: structTypeNode([
            structFieldTypeNode({
                docs: ['Matches src/**/*.ts', 'and lib/**/*.js'],
                name: 'count',
                type: numberTypeNode('u32'),
            }),
        ]),
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the docs stay inside their comments.
    await renderMapContains(renderMap, 'types/rule.ts', [
        '/** Glob such as src/**\\/*.ts */',
        'export type Rule = {',
        '/**',
        ' * Matches src/**\\/*.ts',
        ' * and lib/**\\/*.js',
        ' */',
        'count: number;',
    ]);
});

test('it escapes comment terminators in account docs', async () => {
    // Given an account whose docs contain "*/" on several lines.
    const node = programNode({
        accounts: [
            accountNode({
                docs: ['Stores paths like a/**/*.rs', 'and b/**/*.ts'],
                name: 'config',
            }),
        ],
        name: 'myProgram',
        publicKey: '1111',
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the docs stay inside their comments.
    await renderMapContains(renderMap, 'accounts/config.ts', [
        '/**',
        ' * Stores paths like a/**\\/*.rs',
        ' * and b/**\\/*.ts',
        ' */',
    ]);
});
