/**
 * Two cost lines the writer must be able to read whole (2.21.1): a reply's
 * call table and a Reports tab row. jsdom lays nothing out, so this holds the
 * rules that do it; `docs/pr-reviews/evidence/2.21.1-cost-lines/` measures the
 * drawn result.
 */
import * as fs from 'fs';
import * as path from 'path';

const STYLES = path.join(__dirname, '../../presentation/webview/styles');
const sheet = (file: string) => fs.readFileSync(path.join(STYLES, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The last value each property takes across the rules with exactly this selector. */
function declarations(css: string, selector: string): Record<string, string> {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, names]) => names.split(',').some((name) => name.trim() === selector));
  return Object.fromEntries(rules.flatMap(([, , body]) => body.split(';').filter((line) => line.includes(':'))
    .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()])));
}

describe('cost lines', () => {
  it('keeps words whole in a reply\'s call table, and wraps its second lines at spaces', () => {
    const css = sheet('workshop/shell.css');
    expect(declarations(css, '[data-pm-surface="workshop"] .pm-ws-usage-tip table')).toMatchObject({ 'overflow-wrap': 'normal' });
    expect(declarations(css, '[data-pm-surface="workshop"] .pm-ws-usage-tip td small')).toMatchObject({ 'white-space': 'normal' });
  });

  it('wraps a report row\'s last line, and leaves the shared row as it was', () => {
    const meta = '.pm-ws-session-row-meta';
    expect(declarations(sheet('workshop/savedScreens.css'), `[data-pm-surface="workshop"] .pm-ws-reports-modal ${meta}`))
      .toMatchObject({ 'flex-wrap': 'wrap', 'overflow': 'visible', 'white-space': 'normal' });
    expect(declarations(sheet('fulltab/savedBrowser.css'), `[data-pm-frame="fulltab"] ${meta}`))
      .toMatchObject({ 'overflow': 'hidden', 'white-space': 'nowrap' });
  });
});
