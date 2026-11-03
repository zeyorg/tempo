import fs from 'fs';
import path from 'path';
import ts from 'typescript';

test('rep save failure alert reports uncertainty and support guidance', () => {
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const source = ts.createSourceFile('AppRoot.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const alerts: ts.CallExpression[] = [];
  function visit(node: ts.Node) {
    if (ts.isTryStatement(node) && node.catchClause && node.tryBlock.getText(source).includes('saveUserState(durableState, durableOwnerId)')) {
      function findAlert(child: ts.Node) {
        if (ts.isCallExpression(child) && child.expression.getText(source) === 'Alert.alert') alerts.push(child);
        ts.forEachChild(child, findAlert);
      }
      findAlert(node.catchClause);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(alerts.length, 1, 'expected the rep save failure alert');
  const [title, body] = alerts[0].arguments;
  assert.ok(ts.isStringLiteral(title) && ts.isStringLiteral(body), 'alert copy must be literal');
  assert.match(title.text, /save.*could not be confirmed/i);
  assert.match(body.text, /keep tempo open/i);
  assert.match(body.text, /if (it|this) continues.*support@focustempo\.app/i);
  assert.doesNotMatch(`${title.text} ${body.text}`, /try.*save again|rep (?:was |is )?not saved|rep (?:was |is )?saved/i);
});
