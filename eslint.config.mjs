import ts from 'typescript-eslint'
import next from '@next/eslint-plugin-next'
import hooks from 'eslint-plugin-react-hooks'
export default ts.config({ignores:["**/dist/**","**/.next/**","**/public/**","**/next-env.d.ts"]},...ts.configs.recommended,{files:['**/*.tsx'],plugins:{'react-hooks':hooks,'@next/next':next},rules:{...hooks.configs.recommended.rules,...next.configs.recommended.rules,"@next/next/no-html-link-for-pages":"off"}})
