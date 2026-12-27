/**
 * Server-side HTML report generator.
 * Delegates to the shared email template engine so live frontend previews
 * and scheduled/manual backend emails render identically.
 */
import { renderEmailReport } from "../src/lib/emailTemplate.js";

export function generateReportPayload(userData, reportRange = "current", templateOverride = null, userName = "there") {
  return renderEmailReport({
    userData: userData || {},
    reportRange,
    template: templateOverride || undefined,
    userName,
  });
}

export function generateReportHTML(userData, reportRange = "current", templateOverride = null, userName = "there") {
  return generateReportPayload(userData, reportRange, templateOverride, userName).html;
}
