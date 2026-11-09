import fs from 'fs';
import path from 'path';
import ts from 'typescript';

// Compiles a top-level `function` declaration from AppRoot.tsx against an explicit scope,
// so harnesses that run extracted useCallback arrows can supply the module helpers they call.
const appRootPath = path.join(__dirname, '../src/app/AppRoot.tsx');

export function appRootModuleFunction<T>(name: string, scope: Record<string, unknown>): T {
  const file = ts.createSourceFile(appRootPath, fs.readFileSync(appRootPath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = file.statements.find(
    (statement): statement is ts.FunctionDeclaration => ts.isFunctionDeclaration(statement) && statement.name?.text === name,
  );
  if (!declaration) throw new Error(`${name} missing from AppRoot.tsx`);
  const code = ts.transpileModule(`${declaration.getText(file)}\nreturn ${name};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope)) as T;
}
