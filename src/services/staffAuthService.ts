import type { BotProof } from '../lib/botProof';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { staffCookieSessionsEnabled,staffSessionApi,StaffApiError } from '../lib/staffSessionApi';
import { resolveDepartmentIdentity } from '../features/department/auth/departmentIdentities';
import {
  localSupabaseAdapter,
  type DepartmentRow,
  type DepartmentAccessRequestRow,
  type DepartmentMembershipRow,
  type AccessAuditLogRow,
  type ProfileRow,
} from './LocalSupabaseAdapter';

export type { AccessAuditLogRow };
export type StaffRole = 'main_admin' | 'department_staff' | 'citizen';

export interface DepartmentAccessRequestWithDept extends DepartmentAccessRequestRow {
  department: DepartmentRow;
}

export interface DepartmentMembershipWithDetails extends DepartmentMembershipRow {
  department: DepartmentRow;
  profile: ProfileRow;
}

export interface StaffSession {
  userId: string;
  email: string;
  username?: string;
  fullName: string;
  role: StaffRole;
  departmentId?: string;
  departmentName?: string;
  departmentCode?: string;
  mustChangePassword?: boolean;
  authenticatedAt: string;
}

export interface AdminSession {
  userId: string;
  email: string;
  fullName: string;
  role: 'main_admin';
  authenticatedAt: string;
}

const STAFF_SESSION_KEY = 'awaaz_staff_session_v2';
const ADMIN_SESSION_KEY = 'awaaz_admin_session_v2';

const staffAuthUnavailable = (error: {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
}): boolean =>
  error.name === 'AuthRetryableFetchError' ||
  error.status === 0 ||
  (typeof error.status === 'number' && error.status >= 500) ||
  error.code === 'invalid_api_key' ||
  /network|failed to fetch|fetch failed|timed out|invalid api key/i.test(error.message || '');

class StaffAuthService {
  // ---------------------------------------------------------------------------
  // Departments
  // ---------------------------------------------------------------------------
  public async getDepartments(): Promise<DepartmentRow[]> {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase
        .from('departments')
        .select('*')
        .eq('is_active', true)
        .order('id');
      if (!error && data) return data as DepartmentRow[];
    }
    return localSupabaseAdapter.getDepartments();
  }

  // ---------------------------------------------------------------------------
  // Request Access (Employee submits request)
  // ---------------------------------------------------------------------------
  public async requestDepartmentAccess(params: {
    departmentId: string;
    fullName: string;
    workEmail: string;
    password: string;
  }): Promise<{ success: boolean; requestId?: string; error?: string }> {
    if(staffCookieSessionsEnabled)return {success:false,error:'Staff access is provisioned by authorized administrators. Contact your department head or main administrator.'};
    if (isSupabaseConfigured() && supabase) {
      try {
        // Sign up with Supabase Auth
        const { data: authData, error: authErr } = await supabase.auth.signUp({
          email: params.workEmail,
          password: params.password,
          options: {
            data: {
              full_name: params.fullName,
              department_id: params.departmentId,
              role: 'department_staff',
            },
          },
        });

        if (authErr) {
          return { success: false, error: authErr.message };
        }

        if (authData.user) {
          // Submit request to department_access_requests
          const { data: reqData, error: reqErr } = await supabase
            .from('department_access_requests')
            .insert({
              user_id: authData.user.id,
              department_id: params.departmentId,
              full_name: params.fullName,
              work_email: params.workEmail,
              status: 'pending',
            })
            .select()
            .single();

          if (reqErr) {
            return { success: false, error: reqErr.message };
          }
          return { success: true, requestId: reqData?.id };
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Database error';
        return { success: false, error: message };
      }
    }

    // Fallback to offline / local database
    return localSupabaseAdapter.submitAccessRequest(params);
  }

  // ---------------------------------------------------------------------------
  // Staff Sign-In (Verifies approval status)
  // ---------------------------------------------------------------------------
  public async signInDepartmentStaff(
    workEmail: string,
    passwordAttempt: string
  ): Promise<{
    success: boolean;
    status: 'approved' | 'pending' | 'rejected' | 'revoked' | 'not_found' | 'invalid_password' | 'unavailable';
    session?: StaffSession;
    rejectionReason?: string | null;
    error?: string;
  }> {
    if (!isSupabaseConfigured() && import.meta.env.PROD) {
      return {
        success: false,
        status: 'unavailable',
        error: 'Staff sign-in is not configured. Contact the administrator to connect the authentication service.',
      };
    }
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
          email: workEmail,
          password: passwordAttempt,
        });

        if (authErr) {
          return {
            success: false,
            status: 'invalid_password',
            error: authErr.message,
          };
        }

        const user = authData.user;
        if (!user) {
          return { success: false, status: 'not_found', error: 'User not found.' };
        }

        // Check active membership
        const { data: memberships, error: memErr } = await supabase
          .from('department_memberships')
          .select('*, departments(*)')
          .eq('user_id', user.id);

        if (memErr) {
          return { success: false, status: 'not_found', error: memErr.message };
        }

        const activeMembership = memberships?.find((m) => m.status === 'active');
        if (activeMembership) {
          const staffSession: StaffSession = {
            userId: user.id,
            email: user.email || workEmail,
            fullName: user.user_metadata?.full_name || 'Department Staff',
            role: 'department_staff',
            departmentId: activeMembership.department_id,
            departmentName: activeMembership.departments?.name,
            departmentCode: activeMembership.departments?.code,
            mustChangePassword: Boolean(activeMembership.must_change_password),
            authenticatedAt: new Date().toISOString(),
          };
          this.setStoredStaffSession(staffSession);
          return {
            success: true,
            status: 'approved',
            session: staffSession,
          };
        }

        const suspendedMembership = memberships?.find((m) => m.status === 'suspended');
        if (suspendedMembership) {
          await supabase.auth.signOut();
          return {
            success: false,
            status: 'revoked',
            rejectionReason: suspendedMembership.suspension_reason,
            error: `Your departmental access has been suspended: ${
              suspendedMembership.suspension_reason || 'Suspended by Department Head.'
            }`,
          };
        }

        const revokedMembership = memberships?.find((m) => m.status === 'revoked');
        if (revokedMembership) {
          return {
            success: false,
            status: 'revoked',
            rejectionReason: revokedMembership.revocation_reason,
            error: `Your departmental access has been revoked: ${
              revokedMembership.revocation_reason || 'Access withdrawn by Main Administrator.'
            }`,
          };
        }

        // Two-way role guard: Check if user is a citizen account
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        if (profile?.role === 'citizen') {
          await supabase.auth.signOut();
          return {
            success: false,
            status: 'not_found',
            error: 'This is a citizen account. Please use the citizen sign-in page.',
          };
        }

        // Check requests
        const { data: reqs } = await supabase
          .from('department_access_requests')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1);

        const latestReq = reqs?.[0];
        if (latestReq) {
          if (latestReq.status === 'pending') {
            return {
              success: false,
              status: 'pending',
              error: 'Your access request is currently pending review by the Main Administrator.',
            };
          }
          if (latestReq.status === 'rejected') {
            return {
              success: false,
              status: 'rejected',
              rejectionReason: latestReq.rejection_reason,
              error: `Your access request was rejected: ${
                latestReq.rejection_reason || 'Department verification was unsuccessful.'
              }`,
            };
          }
        }

        return {
          success: false,
          status: 'not_found',
          error: 'No active department membership found for this account.',
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Authentication service error';
        return { success: false, status: 'not_found', error: message };
      }
    }

    // Local / Offline Adapter
    const result = localSupabaseAdapter.authenticateStaff(workEmail, passwordAttempt);
    if (result.success && result.user && result.department) {
      const staffSession: StaffSession = {
        userId: result.user.id,
        email: result.user.email,
        fullName: result.user.full_name,
        role: 'department_staff',
        departmentId: result.department.id,
        departmentName: result.department.name,
        departmentCode: result.department.code,
        authenticatedAt: new Date().toISOString(),
      };
      this.setStoredStaffSession(staffSession);
      return {
        success: true,
        status: 'approved',
        session: staffSession,
      };
    }

    return {
      success: false,
      status: result.status,
      rejectionReason: result.rejectionReason,
      error: result.error,
    };
  }

  // ---------------------------------------------------------------------------
  // Staff Sign-In with Username + Access Key
  // ---------------------------------------------------------------------------
  public async signInDepartmentStaffWithUsername(
    rawUsername: string,
    accessKey: string,
    expectedDeptId?: string,
    botToken?:BotProof
  ): Promise<{
    success: boolean;
    status: 'approved' | 'pending' | 'rejected' | 'revoked' | 'not_found' | 'invalid_password' | 'wrong_department' | 'unavailable';
    session?: StaffSession;
    rejectionReason?: string | null;
    error?: string;
  }> {
    if(staffCookieSessionsEnabled&&isSupabaseConfigured()){
      try{
        const v=await staffSessionApi.login(rawUsername,accessKey,expectedDeptId??null,botToken);
        if(v.role==='admin'||!v.department)return {success:false,status:'not_found',error:'Choose your assigned staff portal.'};
        const session:StaffSession={userId:v.id,email:v.email,username:v.username,fullName:v.fullName??'Department Staff',role:'department_staff',departmentId:v.department,mustChangePassword:v.mustChangePassword,authenticatedAt:new Date().toISOString()};
        this.setStoredStaffSession(session);return {success:true,status:'approved',session};
      }catch(e){
        const rate=e instanceof StaffApiError&&e.status===429;
        const invalid=e instanceof StaffApiError&&[400,401,403].includes(e.status);
        return {success:false,status:invalid?'invalid_password':'unavailable',error:rate?'Too many attempts. Try again later.':invalid?'Invalid credentials or unauthorized staff portal.':'Authentication service unavailable. Please try again.'};
      }
    }
    const identity = isSupabaseConfigured() ? null : resolveDepartmentIdentity(rawUsername);
    // Never authenticate against browser-only demonstration records when a
    // real backend is configured, or when serving a production build.
    if (!isSupabaseConfigured() && import.meta.env.PROD) {
      return {
        success: false,
        status: 'unavailable',
        error: 'Staff sign-in is not configured. Contact the administrator to connect the authentication service.',
      };
    }

    if (!identity) {
      if (isSupabaseConfigured() && supabase) {
        try {
          const cleanId = rawUsername.trim().toLowerCase();
          let authResult;
          if (cleanId.includes('@')) {
            authResult = await supabase.auth.signInWithPassword({ email: cleanId, password: accessKey });
          } else {
            if (!expectedDeptId) {
              return { success: false, status: 'invalid_password', error: 'Select your department before signing in.' };
            }
            const { data: exchange, error: exchangeError } = await supabase.functions.invoke('staff-credential-exchange', {
              body: { identifier: cleanId, department: expectedDeptId, password: accessKey },
            });
            if (exchangeError) {
              const status = (exchangeError as { context?: { status?: number } }).context?.status;
              if (status === 401 || status === 400) {
                return { success: false, status: 'invalid_password', error: 'Invalid username or access key.' };
              }
              return { success: false, status: 'unavailable', error: status === 429
                ? 'Too many attempts. Try again later.'
                : 'Authentication service is unavailable. Check your connection, then try again.' };
            }
            if (typeof exchange?.access_token !== 'string' || typeof exchange?.refresh_token !== 'string') {
              return { success: false, status: 'unavailable', error: 'Authentication service is unavailable. Please try again later.' };
            }
            authResult = await supabase.auth.setSession({
              access_token: exchange.access_token,
              refresh_token: exchange.refresh_token,
            });
          }
          const { data: authData, error: authErr } = authResult;
          const resolvedEmail = authData.user?.email || cleanId;
          if (authErr || !authData.user) {
            return {
              success: false,
              status: authErr && staffAuthUnavailable(authErr) ? 'unavailable' : 'invalid_password',
              error: authErr && staffAuthUnavailable(authErr)
                ? 'Authentication service is unavailable. Check your connection, then try again.'
                : 'Invalid username or access key.',
            };
          }

          const { data: memberships, error: memErr } = await supabase
            .from('department_memberships')
            .select('*, departments(*)')
            .eq('user_id', authData.user.id);
          if (memErr) {
            await supabase.auth.signOut();
            return { success: false, status: 'unavailable', error: 'Unable to verify department access.' };
          }
          const relevant = expectedDeptId
            ? memberships?.filter((m) => m.department_id === expectedDeptId)
            : memberships;
          const suspended = relevant?.find((m) => m.status === 'suspended');
          if (suspended) {
            await supabase.auth.signOut();
            return {
              success: false,
              status: 'revoked',
              rejectionReason: suspended.suspension_reason,
              error: `Your departmental access has been suspended: ${suspended.suspension_reason || 'Suspended by Department Head.'}`,
            };
          }
          const revoked = relevant?.find((m) => m.status === 'revoked');
          if (revoked) {
            await supabase.auth.signOut();
            return {
              success: false,
              status: 'revoked',
              rejectionReason: revoked.revocation_reason,
              error: `Your departmental access has been revoked: ${revoked.revocation_reason || 'Access withdrawn.'}`,
            };
          }
          const active = relevant?.find((m) => m.status === 'active');
          if (!active) {
            await supabase.auth.signOut();
            return {
              success: false,
              status: expectedDeptId && memberships?.some((m) => m.status === 'active') ? 'wrong_department' : 'not_found',
              error: expectedDeptId && memberships?.some((m) => m.status === 'active')
                ? 'This staff account is not authorized for the selected department.'
                : 'No active department membership found for this account.',
            };
          }
          const staffSession: StaffSession = {
            userId: authData.user.id,
            email: resolvedEmail,
            username: active.staff_username || cleanId,
            fullName: authData.user.user_metadata?.full_name || (active.staff_role === 'head' ? 'Head of Department' : 'Field Officer'),
            role: 'department_staff',
            departmentId: active.department_id,
            departmentName: active.departments?.name,
            departmentCode: active.departments?.code,
            mustChangePassword: Boolean(active.must_change_password),
            authenticatedAt: new Date().toISOString(),
          };
          this.setStoredStaffSession(staffSession);
          return { success: true, status: 'approved', session: staffSession };
        } catch {
          return {
            success: false,
            status: 'unavailable',
            error: 'Authentication service is unavailable. Please try again later.',
          };
        }
      }
      // Fallback for test suites or legacy accounts
      const result = localSupabaseAdapter.authenticateStaffWithUsername(
        rawUsername,
        accessKey,
        expectedDeptId
      );
      if (result.success && result.user && result.department) {
        const staffSession: StaffSession = {
          userId: result.user.id,
          email: result.user.email,
          fullName: result.user.full_name,
          role: 'department_staff',
          departmentId: result.department.id,
          departmentName: result.department.name,
          departmentCode: result.department.code,
          authenticatedAt: new Date().toISOString(),
        };
        this.setStoredStaffSession(staffSession);
        return {
          success: true,
          status: 'approved',
          session: staffSession,
        };
      }
      return {
        success: false,
        status: result.status,
        rejectionReason: result.rejectionReason,
        error: result.error,
      };
    }

    // Strict server-side department check: prevent cross-department theme sign-in
    if (expectedDeptId && identity.departmentId !== expectedDeptId) {
      return {
        success: false,
        status: 'wrong_department',
        error: `Access Denied: Your staff account is authorized for "${identity.departmentName}". You cannot access the Roads & Infrastructure console with these credentials.`,
      };
    }

    if (isSupabaseConfigured() && supabase) {
      try {
        const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
          email: identity.authEmail,
          password: accessKey,
        });

        if (authErr) {
          return {
            success: false,
            status: staffAuthUnavailable(authErr) ? 'unavailable' : 'invalid_password',
            error: staffAuthUnavailable(authErr)
              ? 'Authentication service is unavailable. Check your connection or Supabase configuration, then try again.'
              : 'Invalid username or access key.',
          };
        }

        const user = authData.user;
        if (!user) {
          return { success: false, status: 'invalid_password', error: 'Invalid username or access key.' };
        }

        // Check active membership
        const { data: memberships, error: memErr } = await supabase
          .from('department_memberships')
          .select('*, departments(*)')
          .eq('user_id', user.id);

        if (memErr) {
          await supabase.auth.signOut();
          return {
            success: false,
            status: 'unavailable',
            error: 'Unable to verify department access. Please try again later or contact the administrator.',
          };
        }

        const revokedMembership = memberships?.find(
          (m) => m.department_id === identity.departmentId && m.status === 'revoked'
        );
        if (revokedMembership) {
          await supabase.auth.signOut();
          return {
            success: false,
            status: 'revoked',
            rejectionReason: revokedMembership.revocation_reason,
            error: `Your departmental access has been revoked: ${
              revokedMembership.revocation_reason || 'Access withdrawn by Main Administrator.'
            }`,
          };
        }

        const activeMembership = memberships?.find(
          (m) => m.department_id === identity.departmentId && m.status === 'active'
        );
        if (activeMembership) {
          const staffSession: StaffSession = {
            userId: user.id,
            email: identity.authEmail,
            username: identity.username,
            fullName: user.user_metadata?.full_name || identity.defaultTitle,
            role: 'department_staff',
            departmentId: activeMembership.department_id,
            departmentName: activeMembership.departments?.name || identity.departmentName,
            departmentCode: activeMembership.departments?.code || identity.departmentCode,
            mustChangePassword: Boolean(activeMembership.must_change_password),
            authenticatedAt: new Date().toISOString(),
          };
          this.setStoredStaffSession(staffSession);
          return {
            success: true,
            status: 'approved',
            session: staffSession,
          };
        }

        // Two-way role guard: Check if user is a citizen account
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        if (profile?.role === 'citizen') {
          await supabase.auth.signOut();
          return {
            success: false,
            status: 'not_found',
            error: 'This is a citizen account. Please use the citizen sign-in page.',
          };
        }

        await supabase.auth.signOut();
        return {
          success: false,
          status: 'not_found',
          error: 'No active department membership. Ask the main administrator to approve your staff access.',
        };
      } catch {
        return {
          success: false,
          status: 'unavailable',
          error: 'Authentication service is unavailable. Please try again later.',
        };
      }
    }

    // Local / Offline Adapter
    const result = localSupabaseAdapter.authenticateStaffWithUsername(
      rawUsername,
      accessKey,
      expectedDeptId
    );

    if (result.success && result.user && result.department) {
      const staffSession: StaffSession = {
        userId: result.user.id,
        email: identity.authEmail,
        username: identity.username,
        fullName: result.user.full_name,
        role: 'department_staff',
        departmentId: result.department.id,
        departmentName: result.department.name,
        departmentCode: result.department.code,
        authenticatedAt: new Date().toISOString(),
      };
      this.setStoredStaffSession(staffSession);
      return {
        success: true,
        status: 'approved',
        session: staffSession,
      };
    }

    return {
      success: false,
      status: result.status,
      rejectionReason: result.rejectionReason,
      error: result.error,
    };
  }

  public setDepartmentAccessKey(username: string, accessKey: string): boolean {
    return localSupabaseAdapter.setDepartmentAccessKey(username, accessKey);
  }

  // ---------------------------------------------------------------------------
  // Main Administrator Sign-In
  // ---------------------------------------------------------------------------
  public async signInMainAdmin(
    email: string,
    passwordAttempt: string
  ): Promise<{
    success: boolean;
    session?: AdminSession;
    error?: string;
  }> {
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: passwordAttempt,
        });

        if (error || !data.user) {
          return { success: false, error: error?.message || 'Invalid administrator credentials.' };
        }

        // Verify role in profiles
        const { data: profile, error: profErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profErr || profile?.role !== 'main_admin') {
          return {
            success: false,
            error: 'Unauthorized: Account does not have Main Administrator privileges.',
          };
        }

        const adminSession: AdminSession = {
          userId: profile.id,
          email: profile.email,
          fullName: profile.full_name,
          role: 'main_admin',
          authenticatedAt: new Date().toISOString(),
        };
        this.setStoredAdminSession(adminSession);
        return { success: true, session: adminSession };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Database error';
        return { success: false, error: message };
      }
    }

    // Local / Offline Adapter
    const result = localSupabaseAdapter.authenticateAdmin(email, passwordAttempt);
    if (result.success && result.user) {
      const adminSession: AdminSession = {
        userId: result.user.id,
        email: result.user.email,
        fullName: result.user.full_name,
        role: 'main_admin',
        authenticatedAt: new Date().toISOString(),
      };
      this.setStoredAdminSession(adminSession);
      return { success: true, session: adminSession };
    }

    return { success: false, error: result.error };
  }

  // ---------------------------------------------------------------------------
  // Immediate Revocation Real-Time Check
  // ---------------------------------------------------------------------------
  public checkCurrentStaffAccess(userId: string): {
    authorized: boolean;
    status: 'active' | 'revoked' | 'suspended' | 'not_found';
    departmentId?: string;
    reason?: string;
  } {
    // Synchronous immediate check against authoritative state
    return localSupabaseAdapter.checkCurrentStaffAccess(userId);
  }

  // ---------------------------------------------------------------------------
  // Session Persistence
  // ---------------------------------------------------------------------------
  public getCurrentStaffSession(): StaffSession | null {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = sessionStorage.getItem(STAFF_SESSION_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch {
      // Storage unavailable
    }
    return null;
  }

  private setStoredStaffSession(session: StaffSession): void {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
      }
    } catch {
      // Storage unavailable
    }
  }

  public signOutStaff(): void {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem(STAFF_SESSION_KEY);
      }
    } catch {
      // Storage unavailable
    }
  }

  public getCurrentAdminSession(): AdminSession | null {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch {
      // Storage unavailable
    }
    return null;
  }

  private setStoredAdminSession(session: AdminSession): void {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
      }
    } catch {
      // Storage unavailable
    }
  }

  public signOutAdmin(): void {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
      }
    } catch {
      // Storage unavailable
    }
  }

  // ---------------------------------------------------------------------------
  // Main Administrator: Request Approval & Rejection
  // ---------------------------------------------------------------------------
  public async getPendingDepartmentRequests(): Promise<DepartmentAccessRequestWithDept[]> {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase
        .from('department_access_requests')
        .select('*, department:departments(*)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (!error && data) return data as unknown as DepartmentAccessRequestWithDept[];
    }
    return localSupabaseAdapter.getPendingRequests();
  }

  public async getAllDepartmentRequests(): Promise<DepartmentAccessRequestWithDept[]> {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase
        .from('department_access_requests')
        .select('*, department:departments(*)')
        .order('created_at', { ascending: false });

      if (!error && data) return data as unknown as DepartmentAccessRequestWithDept[];
    }
    return localSupabaseAdapter.getAllRequests();
  }

  public async approveDepartmentRequest(
    requestId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (isSupabaseConfigured() && supabase) {
      const { error } = await supabase.rpc('approve_access_request', {
        p_request_id: requestId,
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    const admin = this.getCurrentAdminSession();
    return localSupabaseAdapter.approveAccessRequest(requestId, admin?.userId);
  }

  public async rejectDepartmentRequest(
    requestId: string,
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    if (isSupabaseConfigured() && supabase) {
      const { error } = await supabase.rpc('reject_access_request', {
        p_request_id: requestId,
        p_reason: reason,
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    const admin = this.getCurrentAdminSession();
    return localSupabaseAdapter.rejectAccessRequest(requestId, reason, admin?.userId);
  }

  // ---------------------------------------------------------------------------
  // Main Administrator: Memberships & Immediate Revocation
  // ---------------------------------------------------------------------------
  public async getApprovedDepartmentMemberships(): Promise<DepartmentMembershipWithDetails[]> {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase
        .from('department_memberships')
        .select('*, department:departments(*), profile:profiles(*)')
        .eq('status', 'active')
        .order('approved_at', { ascending: false });

      if (!error && data) return data as unknown as DepartmentMembershipWithDetails[];
    }
    return localSupabaseAdapter.getApprovedMemberships();
  }

  public async getAllDepartmentMemberships(): Promise<DepartmentMembershipWithDetails[]> {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase
        .from('department_memberships')
        .select('*, department:departments(*), profile:profiles(*)')
        .order('created_at', { ascending: false });

      if (!error && data) return data as unknown as DepartmentMembershipWithDetails[];
    }
    return localSupabaseAdapter.getAllMemberships();
  }

  public async revokeDepartmentAccess(
    membershipId: string,
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    if (isSupabaseConfigured() && supabase) {
      const { error } = await supabase.rpc('revoke_staff_access', {
        p_membership_id: membershipId,
        p_reason: reason,
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    const admin = this.getCurrentAdminSession();
    return localSupabaseAdapter.revokeStaffAccess(membershipId, reason, admin?.userId);
  }

  public async suspendDepartmentAccess(
    membershipId: string,
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    if (isSupabaseConfigured() && supabase) {
      const { error } = await supabase.rpc('revoke_staff_access', {
        p_membership_id: membershipId,
        p_reason: `Suspended: ${reason}`,
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    const admin = this.getCurrentAdminSession();
    return localSupabaseAdapter.suspendStaffAccess(membershipId, reason, admin?.userId);
  }

  public async updateStaffRole(
    membershipId: string,
    newRole: 'head' | 'officer',
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    if (isSupabaseConfigured() && supabase) {
      const { error } = await supabase
        .from('department_memberships')
        .update({ staff_role: newRole, updated_at: new Date().toISOString() })
        .eq('id', membershipId);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    const admin = this.getCurrentAdminSession();
    return localSupabaseAdapter.updateStaffRole(membershipId, newRole, reason, admin?.userId);
  }

  public getAccessAuditLog(): AccessAuditLogRow[] {
    return localSupabaseAdapter.getAuditLog();
  }

  public resetLocalDatabase(): void {
    localSupabaseAdapter.resetToDefault();
    this.signOutStaff();
    this.signOutAdmin();
  }
}

export const staffAuthService = new StaffAuthService();
