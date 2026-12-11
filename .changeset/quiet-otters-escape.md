---
'@codama/renderers-js-umi': patch
---

Escape and validate IDL values written into generated code. Docs escape comment terminators, e.g. `src/**/*.ts`, while error messages, addresses and other IDL strings are rendered as escaped string literals. Names used as object keys or property accesses are either cased or escaped. Attributes rendered as they are, such as sizes, offsets, error codes, number formats and strategies, must hold a value of their type, or rendering throws `CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE`. Flags, i.e. the `isSigner`, `isWritable` and `isOptional` account flags, the `fixed` option flag and the `withHeader` byte delta flag, must be booleans too, or `either` for `isSigner`. Attributes given with another type, e.g. a size given as a string, now throw instead of being rendered as they are, and sizes, counts, decimals and error codes must be non-negative integers.

Thanks to HEY Research Lab for reporting this.
