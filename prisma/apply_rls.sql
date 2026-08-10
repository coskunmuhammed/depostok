-- Enable and Force RLS for Notification
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notification_tenant_isolation_policy" ON "Notification";
CREATE POLICY "notification_tenant_isolation_policy" ON "Notification" FOR ALL USING ("tenantId" = current_setting('app.current_tenant_id', true)) WITH CHECK ("tenantId" = current_setting('app.current_tenant_id', true));

-- Enable and Force RLS for NotificationPreference
ALTER TABLE "NotificationPreference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NotificationPreference" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notification_preference_tenant_isolation_policy" ON "NotificationPreference";
CREATE POLICY "notification_preference_tenant_isolation_policy" ON "NotificationPreference" FOR ALL USING ("tenantId" = current_setting('app.current_tenant_id', true)) WITH CHECK ("tenantId" = current_setting('app.current_tenant_id', true));

-- Enable and Force RLS for SavedFilter
ALTER TABLE "SavedFilter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SavedFilter" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "saved_filter_tenant_isolation_policy" ON "SavedFilter";
CREATE POLICY "saved_filter_tenant_isolation_policy" ON "SavedFilter" FOR ALL USING ("tenantId" = current_setting('app.current_tenant_id', true)) WITH CHECK ("tenantId" = current_setting('app.current_tenant_id', true));

-- Enable and Force RLS for ReportJob
ALTER TABLE "ReportJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReportJob" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "report_job_tenant_isolation_policy" ON "ReportJob";
CREATE POLICY "report_job_tenant_isolation_policy" ON "ReportJob" FOR ALL USING ("tenantId" = current_setting('app.current_tenant_id', true)) WITH CHECK ("tenantId" = current_setting('app.current_tenant_id', true));
