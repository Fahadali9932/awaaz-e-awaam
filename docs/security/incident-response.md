# Security monitoring and incident response

The daily GitHub Actions production-security-monitor workflow checks public HTTP response security headers, sensitive-page cache/referrer/indexing rules, retired diagnostics, active intake health and high/critical dependency advisories. No real accounts, complaint content or credentials are used. Failed checks appear as failed Actions runs; GitHub notification preferences determine delivery. This is not a continuous intrusion detection system.

Database metrics: authorized main admins with active AAL2 sessions and service operators can access the aggregate v56_security_metrics RPC. It returns counts only. Review Supabase Auth/Edge logs and Cloudflare request logs through their dashboards; never paste tokens, tracking receipts or private narratives into issue reports.

Incident procedure:
1. Preserve relevant timestamps and deployment IDs; do not export unnecessary PII.
2. Disable affected access or revoke sessions, rotate impacted credentials using the provider dashboard, and isolate compromised endpoints.
3. Assess the impact and restore a known verified release or migrate forward with tests. A frontend rollback does not automatically roll back SQL.
4. Verify authorization boundaries with synthetic accounts; notify the project owner and follow applicable institutional and legal reporting requirements.
5. Record the cause and add regression tests before reopening affected functionality.

Known limitations: Free-plan native leaked-password detection is unavailable. Browser tokens still use Supabase browser storage until an independently tested server-session migration is approved. The privacy policy requires an owner-approved retention and deletion schedule; do not delete existing records without that decision. Automated negative authorization tests are not a substitute for an independent penetration test.
