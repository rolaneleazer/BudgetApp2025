/**
 * Shared Email Report Template Engine
 * Runs identically in the browser (for sandboxed live preview in Email Center)
 * and on the Node.js backend (for scheduled cron reports & test sends).
 */

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DEFAULT_OT_RATES = { weekday: 783.05, weekend: 814.37, weekendOt: 1058.68, taxRate: 0.25 };

export const DEFAULT_EMAIL_TEMPLATE = {
  mode: 'visual', // 'visual' | 'html'
  subject: 'Financial Digest — {{month}} (Net Worth {{netWorth}})',
  headerTitle: 'Personal Financial Report',
  headerSubtitle: 'Automated portfolio & cashflow digest',
  greeting: 'Hi {{userName}}, here is your latest financial snapshot as of {{reportDate}}.',
  footerNote: 'Generated automatically by your Budget App Email Center.',
  theme: 'dark', // 'dark' | 'light'
  sections: {
    kpis: true,
    accounts: true,
    cashflow: true,
    debts: true,
    receivables: true,
    goals: true,
  },
  customHtml: '',
};

export const EMAIL_TEMPLATE_VARIABLES = [
  { token: '{{userName}}', label: 'User Name' },
  { token: '{{month}}', label: 'Report Period' },
  { token: '{{reportDate}}', label: 'Today Date' },
  { token: '{{netWorth}}', label: 'Net Worth' },
  { token: '{{totalAssets}}', label: 'Total Assets' },
  { token: '{{totalDebt}}', label: 'Total Debt' },
  { token: '{{monthlyIncome}}', label: 'Period Income' },
  { token: '{{monthlyExpenses}}', label: 'Period Outflows' },
  { token: '{{monthlySavings}}', label: 'Period Savings' },
  { token: '{{savingsRate}}', label: 'Savings Rate' },
  { token: '{{upcomingReceivables}}', label: 'Upcoming Receivables' },
];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeKey(year, mi) {
  return `${year}-${String(mi + 1).padStart(2, '0')}`;
}

function parseKey(k) {
  const [y, m] = String(k || '').split('-');
  return { year: parseInt(y, 10) || new Date().getFullYear(), monthIdx: (parseInt(m, 10) || 1) - 1 };
}

function displayKey(k) {
  if (!k) return '';
  const { year, monthIdx } = parseKey(k);
  return `${MONTH_NAMES[monthIdx] || 'Month'} ${year}`;
}

function peso(n) {
  const num = Number(n) || 0;
  const sign = num < 0 ? '-' : '';
  return `${sign}₱${Math.abs(Math.round(num)).toLocaleString('en-US')}`;
}

export function normalizeEmailTemplate(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const sec = src.sections && typeof src.sections === 'object' ? src.sections : {};
  return {
    mode: src.mode === 'html' ? 'html' : 'visual',
    subject: typeof src.subject === 'string' && src.subject.trim()
      ? src.subject
      : DEFAULT_EMAIL_TEMPLATE.subject,
    headerTitle: typeof src.headerTitle === 'string'
      ? src.headerTitle
      : DEFAULT_EMAIL_TEMPLATE.headerTitle,
    headerSubtitle: typeof src.headerSubtitle === 'string'
      ? src.headerSubtitle
      : DEFAULT_EMAIL_TEMPLATE.headerSubtitle,
    greeting: typeof src.greeting === 'string'
      ? src.greeting
      : DEFAULT_EMAIL_TEMPLATE.greeting,
    footerNote: typeof src.footerNote === 'string'
      ? src.footerNote
      : DEFAULT_EMAIL_TEMPLATE.footerNote,
    theme: src.theme === 'light' ? 'light' : 'dark',
    sections: {
      kpis: sec.kpis !== false,
      accounts: sec.accounts !== false,
      cashflow: sec.cashflow !== false,
      debts: sec.debts !== false,
      receivables: sec.receivables !== false,
      goals: sec.goals !== false,
    },
    customHtml: typeof src.customHtml === 'string' ? src.customHtml : '',
  };
}

function getReportKeys(reportRange) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const curKey = makeKey(y, m);
  if (reportRange === '3m') {
    const out = [];
    for (let i = 2; i >= 0; i -= 1) {
      const d = new Date(y, m - i, 1);
      out.push(makeKey(d.getFullYear(), d.getMonth()));
    }
    return out;
  }
  if (reportRange === 'ytd') {
    const out = [];
    for (let i = 0; i <= m; i += 1) out.push(makeKey(y, i));
    return out;
  }
  if (reportRange === '12m') {
    const out = [];
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(y, m - i, 1);
      out.push(makeKey(d.getFullYear(), d.getMonth()));
    }
    return out;
  }
  return [curKey];
}

function calcPeriodMetrics(period = {}, otCfg = DEFAULT_OT_RATES) {
  const ot = period?.ot || {};
  const grossOt =
    (Number(ot.weekday) || 0) * (Number(otCfg.weekday) || DEFAULT_OT_RATES.weekday) +
    (Number(ot.weekend) || 0) * (Number(otCfg.weekend) || DEFAULT_OT_RATES.weekend) +
    (Number(ot.weekendOt) || 0) * (Number(otCfg.weekendOt) || DEFAULT_OT_RATES.weekendOt);
  const netOt = grossOt * (1 - (Number(otCfg.taxRate) ?? DEFAULT_OT_RATES.taxRate));
  const extraIncome = Array.isArray(period?.extraIncome)
    ? period.extraIncome.reduce((s, e) => s + (Number(e.amount) || 0), 0)
    : 0;
  const income = (Number(period?.salary) || 0) + netOt + extraIncome;
  const expenses = Array.isArray(period?.expenses)
    ? period.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
    : 0;
  return { income, expenses, savings: income - expenses };
}

function substituteTokens(str, tokenMap, { escapeValues = false } = {}) {
  let out = String(str ?? '');
  Object.entries(tokenMap).forEach(([token, val]) => {
    const replacement = escapeValues ? escapeHtml(val) : String(val ?? '');
    out = out.split(token).join(replacement);
  });
  return out;
}

export function renderEmailReport({
  userData = {},
  reportRange = 'current',
  template: rawTemplate,
  userName = 'there',
} = {}) {
  const budgetData = userData.budget_data || userData.budgetData || {};
  const accounts = Array.isArray(userData.accounts) ? userData.accounts : [];
  const debts = Array.isArray(userData.debts) ? userData.debts : [];
  const majorExpenses = Array.isArray(userData.major_expenses || userData.majorExpenses)
    ? (userData.major_expenses || userData.majorExpenses)
    : [];
  const plannedReceivables = (Array.isArray(budgetData.receivables) ? budgetData.receivables : [])
    .filter((r) => r && r.status !== 'received')
    .sort((a, b) => String(a.expectedDate || '9999').localeCompare(String(b.expectedDate || '9999')));

  const tpl = normalizeEmailTemplate(rawTemplate || budgetData.emailTemplate);
  const otCfg = budgetData.otConfig || DEFAULT_OT_RATES;
  const keys = getReportKeys(reportRange);

  const monthRows = keys.map((k) => {
    const md = budgetData[k] || {};
    const p5 = calcPeriodMetrics(md['5th'] || {}, otCfg);
    const p20 = calcPeriodMetrics(md['20th'] || {}, otCfg);
    const income = p5.income + p20.income;
    const expenses = p5.expenses + p20.expenses;
    const savings = income - expenses;
    return {
      key: k,
      label: displayKey(k),
      income,
      expenses,
      savings,
      rate: income > 0 ? (savings / income) * 100 : 0,
    };
  });

  const periodIncome = monthRows.reduce((s, r) => s + r.income, 0);
  const periodExpenses = monthRows.reduce((s, r) => s + r.expenses, 0);
  const periodSavings = periodIncome - periodExpenses;
  const savingsRate = periodIncome > 0 ? (periodSavings / periodIncome) * 100 : 0;

  // Strict Net Worth separation: receivables are NEVER added into totalAssets or netWorth
  const totalAssets = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const totalDebt = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const netWorth = totalAssets - totalDebt;
  const upcomingReceivablesTotal = plannedReceivables.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const periodLabel =
    keys.length === 1
      ? displayKey(keys[0])
      : `${displayKey(keys[0])} – ${displayKey(keys[keys.length - 1])}`;
  const reportDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const tokens = {
    '{{userName}}': userName || 'there',
    '{{month}}': periodLabel,
    '{{reportDate}}': reportDate,
    '{{netWorth}}': peso(netWorth),
    '{{totalAssets}}': peso(totalAssets),
    '{{totalDebt}}': peso(totalDebt),
    '{{monthlyIncome}}': peso(periodIncome),
    '{{monthlyExpenses}}': peso(periodExpenses),
    '{{monthlySavings}}': peso(periodSavings),
    '{{savingsRate}}': `${savingsRate.toFixed(1)}%`,
    '{{upcomingReceivables}}': peso(upcomingReceivablesTotal),
  };

  const subject = substituteTokens(tpl.subject, tokens, { escapeValues: false });

  // Custom HTML Override Mode
  if (tpl.mode === 'html' && tpl.customHtml.trim()) {
    const html = substituteTokens(tpl.customHtml, tokens, { escapeValues: true });
    return { subject, html, tokens };
  }

  // Visual Builder Mode (Dark Finance or Crisp Light)
  const isLight = tpl.theme === 'light';
  const palette = isLight
    ? {
        bg: '#f2f2f7',
        card: '#ffffff',
        subCard: '#f9fafb',
        border: '#e5e5ea',
        text: '#09090b',
        muted: '#6e6e73',
        accent: '#059669',
        danger: '#dc2626',
        amber: '#d97706',
      }
    : {
        bg: '#000000',
        card: '#1c1c1e',
        subCard: '#2c2c2e',
        border: '#2e2e32',
        text: '#ffffff',
        muted: '#98989f',
        accent: '#10b981',
        danger: '#ff453a',
        amber: '#f59e0b',
      };

  const greetingText = escapeHtml(substituteTokens(tpl.greeting, tokens));
  const titleText = escapeHtml(substituteTokens(tpl.headerTitle, tokens));
  const subtitleText = escapeHtml(substituteTokens(tpl.headerSubtitle, tokens));
  const footerText = escapeHtml(substituteTokens(tpl.footerNote, tokens));

  const sectionsHtml = [];

  if (tpl.sections.kpis) {
    sectionsHtml.push(`
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border-collapse:separate;border-spacing:8px 0;">
        <tr>
          <td width="25%" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;padding:14px;">
            <div style="font-size:11px;color:${palette.muted};margin-bottom:4px;">Net Worth</div>
            <div style="font-family:monospace;font-size:17px;font-weight:700;color:${palette.accent};">${escapeHtml(peso(netWorth))}</div>
          </td>
          <td width="25%" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;padding:14px;">
            <div style="font-size:11px;color:${palette.muted};margin-bottom:4px;">Period Income</div>
            <div style="font-family:monospace;font-size:17px;font-weight:700;color:${palette.text};">${escapeHtml(peso(periodIncome))}</div>
          </td>
          <td width="25%" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;padding:14px;">
            <div style="font-size:11px;color:${palette.muted};margin-bottom:4px;">Outflows</div>
            <div style="font-family:monospace;font-size:17px;font-weight:700;color:${palette.danger};">${escapeHtml(peso(periodExpenses))}</div>
          </td>
          <td width="25%" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;padding:14px;">
            <div style="font-size:11px;color:${palette.muted};margin-bottom:4px;">Savings Rate</div>
            <div style="font-family:monospace;font-size:17px;font-weight:700;color:${periodSavings >= 0 ? palette.accent : palette.danger};">${escapeHtml(savingsRate.toFixed(1))}%</div>
          </td>
        </tr>
      </table>
    `);
  }

  if (tpl.sections.accounts && accounts.length > 0) {
    const sortedAccs = [...accounts].sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0));
    const rowsHtml = sortedAccs
      .slice(0, 12)
      .map(
        (a) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid ${palette.border};font-size:13px;color:${palette.text};">
            <strong>${escapeHtml(a.name || 'Account')}</strong>
            <div style="font-size:11px;color:${palette.muted};">${escapeHtml(a.type || 'Savings')}</div>
          </td>
          <td align="right" style="padding:10px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:13px;font-weight:600;color:${palette.text};">
            ${escapeHtml(peso(a.balance))}
          </td>
        </tr>`
      )
      .join('');
    sectionsHtml.push(`
      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:700;color:${palette.text};margin-bottom:8px;">Accounts &amp; Live Balances (${escapeHtml(peso(totalAssets))})</div>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;overflow:hidden;">
          ${rowsHtml}
        </table>
      </div>
    `);
  }

  if (tpl.sections.cashflow) {
    const cfRows = monthRows
      .map(
        (r) => `
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-size:12px;color:${palette.text};">${escapeHtml(r.label)}</td>
          <td align="right" style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:12px;color:${palette.text};">${escapeHtml(peso(r.income))}</td>
          <td align="right" style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:12px;color:${palette.danger};">${escapeHtml(peso(r.expenses))}</td>
          <td align="right" style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:12px;font-weight:700;color:${r.savings >= 0 ? palette.accent : palette.danger};">${escapeHtml(peso(r.savings))}</td>
        </tr>`
      )
      .join('');
    sectionsHtml.push(`
      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:700;color:${palette.text};margin-bottom:8px;">Monthly Cashflow Summary</div>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;overflow:hidden;">
          <tr style="border-bottom:1px solid ${palette.border};">
            <th align="left" style="padding:9px 12px;font-size:11px;color:${palette.muted};font-weight:600;">Month</th>
            <th align="right" style="padding:9px 12px;font-size:11px;color:${palette.muted};font-weight:600;">Income</th>
            <th align="right" style="padding:9px 12px;font-size:11px;color:${palette.muted};font-weight:600;">Outflows</th>
            <th align="right" style="padding:9px 12px;font-size:11px;color:${palette.muted};font-weight:600;">Net Savings</th>
          </tr>
          ${cfRows}
        </table>
      </div>
    `);
  }

  if (tpl.sections.debts && debts.length > 0) {
    const debtRows = debts
      .map(
        (d) => `
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-size:13px;color:${palette.text};">${escapeHtml(d.name || 'Card')}</td>
          <td align="right" style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:13px;font-weight:600;color:${palette.danger};">${escapeHtml(peso(d.balance))}</td>
        </tr>`
      )
      .join('');
    sectionsHtml.push(`
      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:700;color:${palette.text};margin-bottom:8px;">Debts &amp; Credit Cards (${escapeHtml(peso(totalDebt))})</div>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;overflow:hidden;">
          ${debtRows}
        </table>
      </div>
    `);
  }

  if (tpl.sections.receivables && plannedReceivables.length > 0) {
    const recRows = plannedReceivables
      .slice(0, 8)
      .map(
        (r) => `
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-size:13px;color:${palette.text};">
            <strong>${escapeHtml(r.title || 'Receivable')}</strong>
            <div style="font-size:11px;color:${palette.muted};">${escapeHtml(r.category === 'time_deposit' ? 'Time Deposit Interest' : r.category === 'bonus' ? 'Bonus' : 'Other Payout')} · Expected ${escapeHtml(r.expectedDate || 'TBD')}</div>
          </td>
          <td align="right" style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:13px;font-weight:600;color:${palette.amber};">${escapeHtml(peso(r.amount))}</td>
        </tr>`
      )
      .join('');
    sectionsHtml.push(`
      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:700;color:${palette.text};margin-bottom:4px;">Upcoming Receivables Pipeline (${escapeHtml(peso(upcomingReceivablesTotal))})</div>
        <div style="font-size:11px;color:${palette.muted};margin-bottom:8px;">Planned inflows only — excluded from live Net Worth until received.</div>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;overflow:hidden;">
          ${recRows}
        </table>
      </div>
    `);
  }

  if (tpl.sections.goals) {
    const activeGoals = majorExpenses.filter((g) => g && !g.done);
    if (activeGoals.length > 0) {
      const goalRows = activeGoals
        .slice(0, 6)
        .map(
          (g) => `
          <tr>
            <td style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-size:13px;color:${palette.text};">${escapeHtml(g.name || 'Goal')}</td>
            <td align="right" style="padding:9px 12px;border-bottom:1px solid ${palette.border};font-family:monospace;font-size:12px;color:${palette.muted};">Target ${escapeHtml(peso(g.budget))}</td>
          </tr>`
        )
        .join('');
      sectionsHtml.push(`
        <div style="margin-bottom:20px;">
          <div style="font-size:13px;font-weight:700;color:${palette.text};margin-bottom:8px;">Active Major Goals (${activeGoals.length})</div>
          <table width="100%" cellpadding="0" cellspacing="0" style="background:${palette.subCard};border:1px solid ${palette.border};border-radius:12px;overflow:hidden;">
            ${goalRows}
          </table>
        </div>
      `);
    }
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:${palette.bg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${palette.text};">
  <div style="max-width:620px;margin:0 auto;background:${palette.card};border:1px solid ${palette.border};border-radius:18px;overflow:hidden;">
    <div style="padding:24px 24px 16px;border-bottom:1px solid ${palette.border};">
      <div style="font-size:11px;font-weight:600;color:${palette.accent};margin-bottom:4px;">${escapeHtml(periodLabel)} · ${escapeHtml(reportDate)}</div>
      <h1 style="margin:0;font-size:22px;font-weight:700;letter-spacing:-0.02em;color:${palette.text};">${titleText}</h1>
      ${subtitleText ? `<p style="margin:6px 0 0;font-size:13px;color:${palette.muted};">${subtitleText}</p>` : ''}
    </div>
    <div style="padding:20px 24px;">
      ${greetingText ? `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:${palette.text};">${greetingText}</p>` : ''}
      ${sectionsHtml.join('\n')}
    </div>
    <div style="padding:16px 24px;border-top:1px solid ${palette.border};font-size:11px;color:${palette.muted};text-align:center;">
      ${footerText}
    </div>
  </div>
</body>
</html>`;

  return { subject, html, tokens };
}
