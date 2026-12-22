// The sentences of the five newer languages, by language code. Hindi and English live in script.js and brain.js as before.
import bn from './bn.js';
import mr from './mr.js';
import te from './te.js';
import ta from './ta.js';
import gu from './gu.js';

export const P = { bn, mr, te, ta, gu };
export const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
