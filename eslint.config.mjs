import {defineConfig, globalIgnores} from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier/flat'

// Object and class methods, getters, setters, generators and functions with a
// `this` parameter are allowed, since arrows can't express them.
const noFunctionKeyword = {
  selector:
    "FunctionExpression:not([generator=true]):not(MethodDefinition > .value):not(Property[method=true] > .value):not(Property[kind='get'] > .value):not(Property[kind='set'] > .value):not(:has(> Identifier.params[name='this']))",
  message: 'Use an arrow function instead of the `function` keyword.',
}

// A PascalCase arrow function in a .tsx file is a component and must carry a type annotation.
const componentsUseFC = {
  selector:
    'VariableDeclarator[id.name=/^[A-Z]/]:not([id.typeAnnotation]) > ArrowFunctionExpression.init',
  message: 'Type React components as `const Name: React.FC<Props> = (...) => ...`.',
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  // House style (D-012): arrow functions instead of the `function` keyword.
  {
    rules: {
      'func-style': ['error', 'expression'],
      'prefer-arrow-callback': 'error',
      'no-restricted-syntax': ['error', noFunctionKeyword],
    },
  },
  // House style (D-012): components are typed `const Name: React.FC<Props> = (...) => ...`.
  // Flat config replaces a rule's options rather than merging them, so repeat the rule above.
  {
    files: ['**/*.tsx'],
    rules: {
      'no-restricted-syntax': ['error', noFunctionKeyword, componentsUseFC],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
  ]),
])

export default eslintConfig
