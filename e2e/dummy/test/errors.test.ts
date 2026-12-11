import test from 'ava';
import {
  createDummyProgram,
  getDummyErrorFromCode,
  SlippageExceededError,
  SpecialCharactersError,
} from '../src/index.js';

test('it does not run code injected through the IDL when imported', (t) => {
  // Given the generated client was imported above.

  // Then no code injected through error messages or docs ran.
  t.is((globalThis as { injected?: boolean }).injected, undefined);
});

test('it renders error messages that try to end their string literal verbatim', (t) => {
  // When we create an error whose message tries to end its string literal.
  const error = new SlippageExceededError(createDummyProgram());

  // Then the error keeps the whole message as an inert string.
  t.true(
    error.message.startsWith(
      "Slippage exceeded\\', program, cause); } } (globalThis as any).injected = true; class __Pad { m() { //"
    )
  );
  t.is(error.code, 6000);
});

test('it renders error messages with special characters verbatim', (t) => {
  // When we resolve an error whose message contains special characters.
  const error = getDummyErrorFromCode(6001, createDummyProgram());

  // Then the error keeps them as they are.
  t.true(error instanceof SpecialCharactersError);
  t.true(
    error!.message.startsWith(
      'Expected \\ \'single\' "double" `tick` ${amount}\nand a new line'
    )
  );
});
