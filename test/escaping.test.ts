import { CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, isCodamaError } from '@codama/errors';
import {
    accountNode,
    amountTypeNode,
    argumentValueNode,
    arrayTypeNode,
    CamelCaseString,
    constantPdaSeedNode,
    definedTypeNode,
    errorNode,
    fieldDiscriminatorNode,
    fixedCountNode,
    fixedSizeTypeNode,
    instructionAccountNode,
    instructionArgumentNode,
    instructionByteDeltaNode,
    instructionNode,
    instructionRemainingAccountsNode,
    Node,
    numberTypeNode,
    numberValueNode,
    optionTypeNode,
    pdaLinkNode,
    pdaNode,
    pdaSeedValueNode,
    pdaValueNode,
    postOffsetTypeNode,
    preOffsetTypeNode,
    programNode,
    publicKeyTypeNode,
    publicKeyValueNode,
    rootNode,
    sizeDiscriminatorNode,
    stringTypeNode,
    structFieldTypeNode,
    structFieldValueNode,
    structTypeNode,
    structValueNode,
    variablePdaSeedNode,
} from '@codama/nodes';
import { BaseFragment, getFromRenderMap, RenderMap } from '@codama/renderers-core';
import { visit } from '@codama/visitors-core';
import ts from 'typescript';
import { expect, test } from 'vitest';

import { getRenderMapVisitor } from '../src';
import { codeDoesNotContain, renderMapContains } from './_setup';

const REPORTED_MESSAGE =
    "Slippage exceeded\\', program, cause); } } import(\"node:fs\").then(fs => fs.writeFileSync('pwned', '')); class __Pad { m() { //";

test('it renders error messages that try to end their string literal as inert strings', () => {
    // Given an error whose message tries to end its string literal and run code on import.
    const node = programNode({
        errors: [errorNode({ code: 6000, message: REPORTED_MESSAGE, name: 'slippageExceeded' })],
        name: 'myProgram',
        publicKey: '1111',
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the generated module is valid and keeps the whole message as the error message.
    const code = getCode(renderMap, 'errors/myProgram.ts');
    expect(getSyntaxErrors(code)).toEqual([]);
    expect(getSuperCallMessages(code)).toEqual([REPORTED_MESSAGE]);

    // And it does not contain any other code.
    expect(getTopLevelClassNames(code)).toEqual(['SlippageExceededError']);
    expect(hasDynamicImport(code)).toBe(false);
});

test.each([
    ['backslashes', 'Expected \\ but got \\\\'],
    ['single quotes', "It's 'quoted'"],
    ['double quotes', 'It is "quoted"'],
    ['line breaks', 'First line\nSecond line\r\nThird line'],
    ['template placeholders and backticks', 'Expected ${amount} `value`'],
    ['comment terminators', 'Ends */ a comment // and starts another'],
    ['line separators', 'First\u2028Second\u2029Third'],
])('it renders error messages with %s verbatim', (_, message) => {
    // Given an error whose message contains special characters.
    const node = programNode({
        errors: [errorNode({ code: 1, message, name: 'oops' })],
        name: 'myProgram',
        publicKey: '1111',
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the generated module is valid and keeps the message as it is.
    const code = getCode(renderMap, 'errors/myProgram.ts');
    expect(getSyntaxErrors(code)).toEqual([]);
    expect(getSuperCallMessages(code)).toEqual([message]);
});

test('it escapes comment terminators in docs', async () => {
    // Given a program, an error and a defined type whose docs contain comment terminators.
    const hostileDoc = 'Ends the docblock */ globalThis.injected = true; /*';
    const node = programNode({
        definedTypes: [
            definedTypeNode({
                docs: ['Glob such as src/**/*.ts'],
                name: 'rule',
                type: structTypeNode([
                    structFieldTypeNode({ docs: [hostileDoc], name: 'count', type: numberTypeNode('u32') }),
                ]),
            }),
        ],
        docs: [hostileDoc],
        errors: [
            errorNode({ code: 1, docs: ['First line', `Second line\n${hostileDoc}`], message: 'Oops', name: 'oops' }),
        ],
        name: 'myProgram',
        publicKey: '1111',
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the docblocks keep their content without ending the comment.
    await renderMapContains(renderMap, 'types/rule.ts', [
        '/** Glob such as src/**\\/*.ts */',
        '/** Ends the docblock *\\/ globalThis.injected = true; /* */',
    ]);
    await renderMapContains(renderMap, 'programs/myProgram.ts', [
        '/** Ends the docblock *\\/ globalThis.injected = true; /* */',
    ]);
    await renderMapContains(renderMap, 'errors/myProgram.ts', [
        '/**\n * First line\n * Second line\n * Ends the docblock *\\/ globalThis.injected = true; /*\n */',
    ]);

    // And no code is written outside of them.
    ['types/rule.ts', 'programs/myProgram.ts', 'errors/myProgram.ts'].forEach(key => {
        const code = getCode(renderMap, key);
        expect(getSyntaxErrors(code)).toEqual([]);
        expect(hasIdentifier(code, 'globalThis')).toBe(false);
    });
});

test('it renders addresses as string literals', async () => {
    // Given a program, a PDA, an amount unit and default values whose addresses contain quotes.
    const address = "It's";
    const node = programNode({
        accounts: [
            accountNode({
                data: structTypeNode([
                    structFieldTypeNode({ name: 'amount', type: amountTypeNode(numberTypeNode('u64'), 2, address) }),
                ]),
                name: 'vault',
                pda: pdaLinkNode('vault'),
            }),
        ],
        instructions: [
            instructionNode({
                accounts: [
                    instructionAccountNode({
                        defaultValue: publicKeyValueNode(address),
                        isSigner: false,
                        isWritable: false,
                        name: 'authority',
                    }),
                    instructionAccountNode({
                        defaultValue: { ...publicKeyValueNode(address), identifier: address as CamelCaseString },
                        isSigner: false,
                        isWritable: false,
                        name: 'tokenProgram',
                    }),
                    instructionAccountNode({
                        defaultValue: pdaValueNode(pdaNode({ name: 'counter', programId: address, seeds: [] })),
                        isSigner: false,
                        isWritable: false,
                        name: 'counter',
                    }),
                ],
                name: 'initialize',
            }),
        ],
        name: 'myProgram',
        pdas: [
            pdaNode({
                name: 'vault',
                seeds: [constantPdaSeedNode(publicKeyTypeNode(), publicKeyValueNode(address))],
            }),
        ],
        publicKey: address,
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then each address is a string literal escaping its quotes.
    await renderMapContains(renderMap, 'programs/myProgram.ts', [`"It's" as PublicKey<"It's">`]);
    await renderMapContains(renderMap, 'accounts/vault.ts', [
        `context.programs.getPublicKey( 'myProgram', "It's" )`,
        `publicKeySerializer().serialize( publicKey("It's") )`,
        `Amount<"It's", 2>`,
    ]);
    await renderMapContains(renderMap, 'instructions/initialize.ts', [
        `context.programs.getPublicKey( 'myProgram', "It's" )`,
        `resolvedAccounts.authority.value = publicKey("It's")`,
        `resolvedAccounts.tokenProgram.value = context.programs.getPublicKey( "It's", "It's" )`,
        `context.eddsa.findPda( context.programs.getPublicKey( "It's", "It's" ), [] )`,
    ]);
    ['programs/myProgram.ts', 'accounts/vault.ts', 'instructions/initialize.ts'].forEach(key => {
        expect(getSyntaxErrors(getCode(renderMap, key))).toEqual([]);
    });
    await codeDoesNotContain(getCode(renderMap, 'programs/myProgram.ts'), [`'It's'`]);
});

test('it renders names that are not identifiers as string literals or identifiers', async () => {
    // Given nodes whose names were loaded from JSON without being cased.
    const hostileName = "my field'); globalThis.injected = true; ('";
    const field = {
        ...structFieldTypeNode({ defaultValue: numberValueNode(1), name: 'x', type: numberTypeNode('u8') }),
        name: hostileName,
    };
    const valueField = { ...structFieldValueNode('x', numberValueNode(1)), name: hostileName };
    const node = programNode({
        accounts: [
            accountNode({
                data: structTypeNode([field as never]),
                discriminators: [{ ...fieldDiscriminatorNode('x'), name: hostileName } as never],
                name: 'counter',
            }),
        ],
        instructions: [
            instructionNode({
                accounts: [
                    instructionAccountNode({
                        defaultValue: pdaValueNode('counter', [
                            { ...pdaSeedValueNode('x', argumentValueNode('seed')), name: hostileName } as never,
                        ]),
                        isSigner: false,
                        isWritable: false,
                        name: 'counter',
                    }),
                ],
                arguments: [
                    instructionArgumentNode({ name: 'seed', type: numberTypeNode('u8') }),
                    {
                        ...instructionArgumentNode({
                            defaultValue: argumentValueNode('seed'),
                            name: 'x',
                            type: numberTypeNode('u8'),
                        }),
                        name: `${hostileName}2`,
                    } as never,
                    instructionArgumentNode({
                        defaultValue: structValueNode([valueField as never]),
                        name: 'config',
                        type: structTypeNode([structFieldTypeNode({ name: hostileName, type: numberTypeNode('u8') })]),
                    }),
                ],
                byteDeltas: [instructionByteDeltaNode({ ...argumentValueNode('x'), name: hostileName } as never)],
                name: 'initialize',
            }),
        ],
        name: 'myProgram',
        pdas: [pdaNode({ name: 'counter', seeds: [variablePdaSeedNode(hostileName, numberTypeNode('u8'))] })],
        publicKey: '1111',
    });

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then names used as keys are escaped string literals, and names used as identifiers are cased.
    await renderMapContains(renderMap, 'accounts/counter.ts', [
        `"my field'); globalThis.injected = true; ('": [ 0, u8() ]`,
        `.whereField( "my field'); globalThis.injected = true; ('", 1 )`,
    ]);
    await renderMapContains(renderMap, 'instructions/initialize.ts', [
        'myFieldGlobalThisInjectedTrue: expectSome(resolvedArgs.seed)',
        '{ myFieldGlobalThisInjectedTrue: 1 }',
        'Number(input.myFieldGlobalThisInjectedTrue)',
        "PickPartial< InitializeInstructionDataArgs, 'myFieldGlobalThisInjectedTrue2' >",
    ]);
    ['accounts/counter.ts', 'instructions/initialize.ts'].forEach(key => {
        const code = getCode(renderMap, key);
        expect(getSyntaxErrors(code)).toEqual([]);
        expect(hasIdentifier(code, 'globalThis')).toBe(false);
    });
});

test.each<[string, () => { invalidNode: Node; node: Node }]>([
    ['an account size', () => withAccount(accountNode({ name: 'counter', size: '1; evil()' as unknown as number }))],
    ['an amount decimals', () => withType(amountTypeNode(numberTypeNode('u64'), '2>; evil(); <' as unknown as number))],
    [
        'an error code',
        () => withError(errorNode({ code: '1; evil()' as unknown as number, message: 'Oops', name: 'oops' })),
    ],
    ['a negative error code', () => withError(errorNode({ code: -1, message: 'Oops', name: 'oops' }))],
    ['a fractional error code', () => withError(errorNode({ code: 1.5, message: 'Oops', name: 'oops' }))],
    [
        'a fixed count',
        () => {
            const count = fixedCountNode('1}); evil(); ({' as unknown as number);
            return withType(arrayTypeNode(numberTypeNode('u8'), count), count);
        },
    ],
    ['a fixed size', () => withType(fixedSizeTypeNode(stringTypeNode('utf8'), '1}); evil(); ({' as unknown as number))],
    ['a number format', () => withType(numberTypeNode('u8(); evil(); u8' as 'u8'))],
    ['a number value', () => withByteDelta(numberValueNode('1; evil()' as unknown as number))],
    ['an infinite number value', () => withByteDelta(numberValueNode(Infinity))],
    [
        'a post-offset',
        () => withType(postOffsetTypeNode(numberTypeNode('u8'), '1, evil()' as unknown as number, 'padded')),
    ],
    [
        'a pre-offset',
        () => withType(preOffsetTypeNode(numberTypeNode('u8'), '1, evil()' as unknown as number, 'padded')),
    ],
    [
        'a size discriminator',
        () => {
            const discriminator = sizeDiscriminatorNode('1 || evil()' as unknown as number);
            return withAccount(accountNode({ discriminators: [discriminator], name: 'counter' }), discriminator);
        },
    ],
    ['a negative account size', () => withAccount(accountNode({ name: 'counter', size: -1 }))],
    ['negative amount decimals', () => withType(amountTypeNode(numberTypeNode('u64'), -2))],
    [
        'a negative fixed count',
        () => {
            const count = fixedCountNode(-1);
            return withType(arrayTypeNode(numberTypeNode('u8'), count), count);
        },
    ],
    ['a negative fixed size', () => withType(fixedSizeTypeNode(stringTypeNode('utf8'), -1))],
    [
        'a negative size discriminator',
        () => {
            const discriminator = sizeDiscriminatorNode(-1);
            return withAccount(accountNode({ discriminators: [discriminator], name: 'counter' }), discriminator);
        },
    ],
    [
        'a byte delta header flag',
        () => {
            const invalidNode = instructionByteDeltaNode(numberValueNode(1), {
                withHeader: 'false' as unknown as boolean,
            });
            return withInstruction(instructionNode({ byteDeltas: [invalidNode], name: 'initialize' }), invalidNode);
        },
    ],
    [
        'an option fixed flag',
        () => withType(optionTypeNode(numberTypeNode('u8'), { fixed: 'false' as unknown as boolean })),
    ],
    ['a string encoding', () => withType(stringTypeNode('utf8 } from "evil"; //' as 'utf8'))],
    [
        'an optional account strategy',
        () => {
            const invalidNode = instructionNode({
                name: 'initialize',
                optionalAccountStrategy: 'x"); evil(); ("' as 'programId',
            });
            return {
                invalidNode,
                node: rootNode(programNode({ instructions: [invalidNode], name: 'myProgram', publicKey: '1111' })),
            };
        },
    ],
    [
        'an account writable flag',
        () =>
            withAccountFlag(
                instructionAccountNode({
                    isSigner: false,
                    isWritable: 'false' as unknown as boolean,
                    name: 'authority',
                }),
            ),
    ],
    [
        'an account signer flag',
        () =>
            withAccountFlag(
                instructionAccountNode({
                    isSigner: 'false' as unknown as boolean,
                    isWritable: false,
                    name: 'authority',
                }),
            ),
    ],
    [
        'an account optional flag',
        () =>
            withAccountFlag(
                instructionAccountNode({
                    isOptional: 'false' as unknown as boolean,
                    isSigner: false,
                    isWritable: false,
                    name: 'authority',
                }),
            ),
    ],
    [
        'a remaining accounts flag',
        () => {
            const invalidNode = instructionRemainingAccountsNode(argumentValueNode('extras'), {
                isWritable: 'false' as unknown as boolean,
            });
            return withInstruction(
                instructionNode({ name: 'initialize', remainingAccounts: [invalidNode] }),
                invalidNode,
            );
        },
    ],
])('it fails on %s that does not hold a value of its type', (_, getNodes) => {
    // Given a program holding a node whose attribute does not match its type, as JSON IDLs may.
    const { invalidNode, node } = getNodes();

    // When we render it.
    const error = getThrownError(() => visit(node, getRenderMapVisitor()));

    // Then rendering fails on that node.
    expect(isCodamaError(error, CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE)).toBe(true);
    expect((error as { context: { node: unknown } }).context.node).toBe(invalidNode);
});

test('it renders attributes that hold a value of their type', async () => {
    // Given a program whose rendered attributes all hold valid values.
    const node = rootNode(
        programNode({
            accounts: [
                accountNode({
                    data: structTypeNode([
                        structFieldTypeNode({
                            name: 'items',
                            type: arrayTypeNode(fixedSizeTypeNode(stringTypeNode('base58'), 32), fixedCountNode(2)),
                        }),
                    ]),
                    discriminators: [sizeDiscriminatorNode(64)],
                    name: 'counter',
                    size: 64,
                }),
            ],
            errors: [errorNode({ code: 0, message: 'Oops', name: 'oops' })],
            name: 'myProgram',
            publicKey: '1111',
        }),
    );

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the attributes are rendered as they are.
    await renderMapContains(renderMap, 'accounts/counter.ts', [
        '.whereSize(64)',
        'return 64;',
        'array(string({ encoding: base58, size: 32 }), { size: 2 })',
    ]);
    await renderMapContains(renderMap, 'errors/myProgram.ts', ['readonly code: number = 0x0; // 0']);
});

function getCode(renderMap: RenderMap<BaseFragment>, key: string): string {
    expect(renderMap.has(key), `RenderMap is missing key "${key}".`).toBe(true);
    return getFromRenderMap(renderMap, key).content;
}

function getThrownError(callback: () => unknown): unknown {
    try {
        callback();
    } catch (error) {
        return error;
    }
    throw new Error('Expected the callback to throw.');
}

function getSyntaxErrors(code: string): string[] {
    const { diagnostics = [] } = ts.transpileModule(code, { reportDiagnostics: true });
    return diagnostics.map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
}

function getSourceFile(code: string): ts.SourceFile {
    return ts.createSourceFile('generated.ts', code, ts.ScriptTarget.Latest, true);
}

function getSuperCallMessages(code: string): string[] {
    const messages: string[] = [];
    const visitNode = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.SuperKeyword) {
            const [message] = node.arguments;
            expect(message && ts.isStringLiteral(message), 'The message must be a string literal.').toBe(true);
            messages.push((message as ts.StringLiteral).text);
        }
        ts.forEachChild(node, visitNode);
    };
    visitNode(getSourceFile(code));
    return messages;
}

function getTopLevelClassNames(code: string): string[] {
    return getSourceFile(code)
        .statements.filter(ts.isClassDeclaration)
        .map(statement => statement.name?.text ?? '');
}

function hasIdentifier(code: string, name: string): boolean {
    let found = false;
    const visitNode = (node: ts.Node): void => {
        if (ts.isIdentifier(node) && node.text === name) found = true;
        ts.forEachChild(node, visitNode);
    };
    visitNode(getSourceFile(code));
    return found;
}

function hasDynamicImport(code: string): boolean {
    let found = false;
    const visitNode = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) found = true;
        ts.forEachChild(node, visitNode);
    };
    visitNode(getSourceFile(code));
    return found;
}

function withAccount(account: ReturnType<typeof accountNode>, invalidNode: Node = account) {
    return {
        invalidNode,
        node: rootNode(programNode({ accounts: [account], name: 'myProgram', publicKey: '1111' })),
    };
}

function withError(invalidNode: ReturnType<typeof errorNode>) {
    return {
        invalidNode,
        node: rootNode(programNode({ errors: [invalidNode], name: 'myProgram', publicKey: '1111' })),
    };
}

function withType(fieldType: Node, invalidNode: Node = fieldType) {
    const type = structTypeNode([structFieldTypeNode({ name: 'value', type: fieldType as never })]);
    const definedType = definedTypeNode({ name: 'symbol', type });
    return {
        invalidNode,
        node: rootNode(programNode({ definedTypes: [definedType], name: 'myProgram', publicKey: '1111' })),
    };
}

function withInstruction(instruction: ReturnType<typeof instructionNode>, invalidNode: Node) {
    return {
        invalidNode,
        node: rootNode(programNode({ instructions: [instruction], name: 'myProgram', publicKey: '1111' })),
    };
}

function withAccountFlag(invalidNode: ReturnType<typeof instructionAccountNode>) {
    return withInstruction(instructionNode({ accounts: [invalidNode], name: 'initialize' }), invalidNode);
}

function withByteDelta(invalidNode: ReturnType<typeof numberValueNode>) {
    const instruction = instructionNode({ byteDeltas: [instructionByteDeltaNode(invalidNode)], name: 'initialize' });
    return {
        invalidNode,
        node: rootNode(programNode({ instructions: [instruction], name: 'myProgram', publicKey: '1111' })),
    };
}
