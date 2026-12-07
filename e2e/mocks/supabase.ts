import type { Page, Route } from '@playwright/test';

export const MOCK_SUPABASE_URL = 'http://supabase.test';

export type UserRole = 'admin' | 'supervisor' | 'monitor';

export interface MockAuthUser {
  id: string;
  email: string;
  password: string;
  role: UserRole;
  full_name: string;
}

export interface MockSchool {
  id: string;
  name: string;
}

export interface MockClass {
  id: string;
  name: string;
  school_id: string;
  is_active: boolean;
}

export interface MockMonitor {
  id: string;
  first_name: string;
  last_name: string;
  code: number;
  school_id: string;
  created_at: string;
}

export interface MockAllergen {
  id: string;
  name: string;
}

export interface MockChild {
  id: string;
  first_name: string;
  last_name: string;
  class_id: string;
  is_active: boolean;
  created_at: string;
}

export interface MockChildAllergen {
  child_id: string;
  allergen_id: string;
}

export interface MockChildLunchDays {
  child_id: string;
  school_id: string;
  weekdays: number[];
}

export interface MockIncident {
  id: string;
  description: string;
  created_at: string;
  child_id: string;
}

export interface MockDevice {
  id: string;
  school_id: string;
  name: string;
  active: boolean;
  last_seen_at: string | null;
  created_at: string;
  revoked_at: string | null;
}

export interface MockDeviceClaim {
  id: string;
  device_id: string;
  device_identifier: string;
  claimed_at: string;
}

export interface MockAttendanceRow {
  child_id: string;
  class_id: string;
  school_id: string;
  attendance_date: string;
  present: boolean;
  confirmed_by: string;
  confirmed_at: string;
}

export interface MockUserProfile {
  id: string;
  full_name: string;
}

export type CapabilityKey =
  | 'family_meal_records'
  | 'monitor_internal_notifications'
  | 'monitor_daily_summary';

export interface MockSupervisor {
  supervisor_id: string;
  full_name: string | null;
  active: boolean;
  assigned_school_ids: string[];
}

export interface MockSchoolRegistrationCode {
  school_id: string;
  code: string;
  active: boolean;
  created_at: string;
  updated_at: string;
  rotated_at: string;
}

export interface MockParentInvitation {
  id: string;
  school_id: string;
  child_id: string;
  slot_label: string;
  status: 'pending' | 'consumed' | 'revoked' | 'expired';
  expires_at: string;
  created_at: string;
  consumed_at: string | null;
  consumed_by_email: string | null;
  revoked_at: string | null;
  link_revoked_at: string | null;
}

export interface MockLinkedParent {
  child_id: string;
  parent_id: string;
  email: string | null;
  full_name: string | null;
  active: boolean;
  email_confirmed_at: string | null;
  invitation_slot_label: string | null;
  linked_at: string | null;
}

export interface MockMenu {
  id: string;
  type: string;
  name?: string;
  first_course: string;
  second_course: string;
  side: string | null;
  salad: string | null;
  dessert: string | null;
}

export interface MockMenuSchool {
  id: string;
  menu_id: string;
  school_id: string;
  date: string;
}

export interface MockDbState {
  authUsers: MockAuthUser[];
  schools: MockSchool[];
  classes: MockClass[];
  monitors: MockMonitor[];
  allergens: MockAllergen[];
  children: MockChild[];
  child_allergens: MockChildAllergen[];
  child_lunch_days: MockChildLunchDays[];
  incidents: MockIncident[];
  devices: MockDevice[];
  device_claims: MockDeviceClaim[];
  daily_attendance: MockAttendanceRow[];
  users: MockUserProfile[];
  school_capabilities: Record<string, Partial<Record<CapabilityKey, boolean>>>;
  class_capabilities: Record<string, Partial<Record<CapabilityKey, boolean>>>;
  supervisors: MockSupervisor[];
  school_registration_codes: MockSchoolRegistrationCode[];
  parent_invitations: MockParentInvitation[];
  linked_parents: MockLinkedParent[];
  menus: MockMenu[];
  menus_schools: MockMenuSchool[];
}

const CAPABILITY_KEYS: CapabilityKey[] = [
  'family_meal_records',
  'monitor_internal_notifications',
  'monitor_daily_summary',
];

export const TEST_USERS: Record<UserRole, MockAuthUser> = {
  admin: {
    id: 'user-admin-1',
    email: 'admin@llumitaula.test',
    password: 'password123',
    role: 'admin',
    full_name: 'Admin Principal',
  },
  supervisor: {
    id: 'user-supervisor-1',
    email: 'supervisor@llumitaula.test',
    password: 'password123',
    role: 'supervisor',
    full_name: 'Marta Ruiz',
  },
  monitor: {
    id: 'user-monitor-1',
    email: 'monitor@llumitaula.test',
    password: 'password123',
    role: 'monitor',
    full_name: 'Ana García',
  },
};

export function getMonthWorkdays(year: number, monthIndex: number): string[] {
  const days: string[] = [];
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  for (let day = 1; day <= lastDay; day += 1) {
    const date = new Date(year, monthIndex, day);
    const weekday = date.getDay();
    if (weekday !== 0 && weekday !== 6) {
      days.push(
        `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      );
    }
  }
  return days;
}

export function createDefaultMockState(overrides: Partial<MockDbState> = {}): MockDbState {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentWorkdays = getMonthWorkdays(currentYear, currentMonth);
  const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
  const prevWorkdays = getMonthWorkdays(prevMonthDate.getFullYear(), prevMonthDate.getMonth());

  const day1 = currentWorkdays[0] ?? `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-02`;
  const day2 = currentWorkdays[1] ?? day1;
  const prevDay1 = prevWorkdays[0] ?? '2026-01-05';

  const base: MockDbState = {
    authUsers: [TEST_USERS.admin, TEST_USERS.supervisor, TEST_USERS.monitor],
    schools: [
      { id: 'school-1', name: 'CEIP Sol' },
      { id: 'school-2', name: 'CEIP Luna' },
    ],
    classes: [
      { id: 'class-1', name: 'Infantil 3 años', school_id: 'school-1', is_active: true },
      { id: 'class-2', name: 'Primaria 1º', school_id: 'school-1', is_active: true },
      { id: 'class-3', name: 'Taller Inactivo', school_id: 'school-1', is_active: false },
      { id: 'class-4', name: 'Infantil 4 años', school_id: 'school-2', is_active: true },
    ],
    monitors: [
      {
        id: 'mon-1',
        first_name: 'Ana',
        last_name: 'García',
        code: 1234,
        school_id: 'school-1',
        created_at: '2026-01-10T09:00:00.000Z',
      },
      {
        id: 'mon-2',
        first_name: 'Luis',
        last_name: 'Pérez',
        code: 2345,
        school_id: 'school-1',
        created_at: '2026-01-11T09:00:00.000Z',
      },
    ],
    allergens: [
      { id: 'alg-1', name: 'Gluten' },
      { id: 'alg-2', name: 'Lactosa' },
      { id: 'alg-3', name: 'Huevo' },
    ],
    children: [
      {
        id: 'child-1',
        first_name: 'Sofía',
        last_name: 'Martínez',
        class_id: 'class-1',
        is_active: true,
        created_at: '2026-01-15T09:00:00.000Z',
      },
      {
        id: 'child-2',
        first_name: 'Mateo',
        last_name: 'López',
        class_id: 'class-1',
        is_active: true,
        created_at: '2026-01-16T09:00:00.000Z',
      },
      {
        id: 'child-3',
        first_name: 'Lucas',
        last_name: 'Fernández',
        class_id: 'class-2',
        is_active: true,
        created_at: '2026-01-17T09:00:00.000Z',
      },
      {
        id: 'child-4',
        first_name: 'Elena',
        last_name: 'Inactiva',
        class_id: 'class-1',
        is_active: false,
        created_at: '2026-01-18T09:00:00.000Z',
      },
      {
        id: 'child-5',
        first_name: 'Hugo',
        last_name: 'Navarro',
        class_id: 'class-4',
        is_active: true,
        created_at: '2026-01-19T09:00:00.000Z',
      },
    ],
    child_allergens: [
      { child_id: 'child-1', allergen_id: 'alg-1' },
      { child_id: 'child-2', allergen_id: 'alg-2' },
      { child_id: 'child-5', allergen_id: 'alg-1' },
    ],
    child_lunch_days: [
      { child_id: 'child-1', school_id: 'school-1', weekdays: [1, 2, 3, 4, 5] },
      { child_id: 'child-2', school_id: 'school-1', weekdays: [1, 2, 3, 4, 5] },
      { child_id: 'child-3', school_id: 'school-1', weekdays: [1, 3, 5] },
    ],
    incidents: [
      {
        id: 'inc-1',
        description: 'No quiso tomar el segundo plato durante el servicio de comedor.',
        created_at: '2026-02-10T13:30:00.000Z',
        child_id: 'child-1',
      },
      {
        id: 'inc-2',
        description: 'Pequeño golpe leve en el patio tras la comida; revisado sin consecuencias.',
        created_at: '2026-02-11T14:15:00.000Z',
        child_id: 'child-3',
      },
    ],
    devices: [
      {
        id: 'dev-1',
        school_id: 'school-1',
        name: 'Tablet Comedor 1',
        active: true,
        last_seen_at: '2026-02-12T12:00:00.000Z',
        created_at: '2026-01-05T10:00:00.000Z',
        revoked_at: null,
      },
      {
        id: 'dev-2',
        school_id: 'school-1',
        name: 'Tablet Comedor 2',
        active: false,
        last_seen_at: null,
        created_at: '2026-01-06T10:00:00.000Z',
        revoked_at: '2026-02-01T10:00:00.000Z',
      },
    ],
    device_claims: [
      {
        id: 'claim-1',
        device_id: 'dev-1',
        device_identifier: 'iPad-Comedor-A1',
        claimed_at: '2026-01-08T08:30:00.000Z',
      },
    ],
    daily_attendance: [
      {
        child_id: 'child-1',
        class_id: 'class-1',
        school_id: 'school-1',
        attendance_date: day1,
        present: true,
        confirmed_by: 'user-monitor-1',
        confirmed_at: `${day1}T12:30:00.000Z`,
      },
      {
        child_id: 'child-2',
        class_id: 'class-1',
        school_id: 'school-1',
        attendance_date: day1,
        present: false,
        confirmed_by: 'user-monitor-1',
        confirmed_at: `${day1}T12:30:00.000Z`,
      },
      {
        child_id: 'child-3',
        class_id: 'class-2',
        school_id: 'school-1',
        attendance_date: day2,
        present: true,
        confirmed_by: 'user-monitor-1',
        confirmed_at: `${day2}T12:30:00.000Z`,
      },
      {
        child_id: 'child-1',
        class_id: 'class-1',
        school_id: 'school-1',
        attendance_date: prevDay1,
        present: true,
        confirmed_by: 'user-monitor-1',
        confirmed_at: `${prevDay1}T12:30:00.000Z`,
      },
    ],
    users: [
      { id: 'user-admin-1', full_name: 'Admin Principal' },
      { id: 'user-supervisor-1', full_name: 'Marta Ruiz' },
      { id: 'user-monitor-1', full_name: 'Ana García' },
    ],
    school_capabilities: {
      'school-1': {
        family_meal_records: true,
        monitor_internal_notifications: true,
        monitor_daily_summary: false,
      },
    },
    class_capabilities: {},
    supervisors: [
      {
        supervisor_id: 'sup-1',
        full_name: 'Marta Ruiz',
        active: true,
        assigned_school_ids: ['school-1'],
      },
      {
        supervisor_id: 'sup-2',
        full_name: 'Carlos Gil',
        active: true,
        assigned_school_ids: [],
      },
    ],
    school_registration_codes: [],
    parent_invitations: [
      {
        id: 'inv-1',
        school_id: 'school-1',
        child_id: 'child-1',
        slot_label: 'Tutor 1',
        status: 'consumed',
        expires_at: '2026-12-31T23:59:59.000Z',
        created_at: '2026-01-20T10:00:00.000Z',
        consumed_at: '2026-01-21T11:00:00.000Z',
        consumed_by_email: 'familia@ejemplo.com',
        revoked_at: null,
        link_revoked_at: null,
      },
    ],
    linked_parents: [
      {
        child_id: 'child-1',
        parent_id: 'parent-1',
        email: 'familia@ejemplo.com',
        full_name: 'Laura Martínez',
        active: true,
        email_confirmed_at: '2026-01-21T11:05:00.000Z',
        invitation_slot_label: 'Tutor 1',
        linked_at: '2026-01-21T11:00:00.000Z',
      },
    ],
    menus: [],
    menus_schools: [],
  };

  return { ...base, ...overrides };
}

function base64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function createMockJwt(user: MockAuthUser): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      aud: 'authenticated',
      exp: 2082758400, // 2036-01-01
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      app_metadata: {
        provider: 'email',
        role: user.role,
      },
      user_metadata: {
        full_name: user.full_name,
      },
    }),
  );
  return `${header}.${payload}.mock-signature`;
}

export function createMockSession(user: MockAuthUser) {
  const access_token = createMockJwt(user);
  return {
    access_token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 2082758400,
    refresh_token: `refresh-${user.id}`,
    user: {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      email_confirmed_at: '2026-01-01T00:00:00.000Z',
      app_metadata: {
        provider: 'email',
        role: user.role,
      },
      user_metadata: {
        full_name: user.full_name,
      },
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  };
}

export async function seedAuthSession(page: Page, role: UserRole): Promise<void> {
  const user = TEST_USERS[role];
  const session = createMockSession(user);
  await page.addInitScript(
    ({ key, sessionJson }) => {
      if (!window.sessionStorage.getItem('__e2e_auth_seeded')) {
        window.localStorage.setItem(key, sessionJson);
        window.sessionStorage.setItem('__e2e_auth_seeded', '1');
      }
      window.print = () => {
        const win = window as unknown as { __printCount?: number };
        win.__printCount = (win.__printCount ?? 0) + 1;
      };
    },
    { key: 'sb-supabase-auth-token', sessionJson: JSON.stringify(session) },
  );
}

export async function stubWindowPrint(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.print = () => {
      const win = window as unknown as { __printCount?: number };
      win.__printCount = (win.__printCount ?? 0) + 1;
    };
  });
}

function parseInValues(raw: string): string[] {
  const trimmed = raw.trim();
  const inner = trimmed.startsWith('(') && trimmed.endsWith(')')
    ? trimmed.slice(1, -1)
    : trimmed;
  if (!inner) return [];
  return inner.split(',').map((item) => item.trim().replace(/^"|"$/g, ''));
}

function matchesCondition(value: unknown, condition: string): boolean {
  if (condition.startsWith('eq.')) {
    const target = condition.slice(3);
    if (typeof value === 'boolean') return String(value) === target;
    return String(value ?? '') === target;
  }
  if (condition.startsWith('neq.')) {
    const target = condition.slice(4);
    if (typeof value === 'boolean') return String(value) !== target;
    return String(value ?? '') !== target;
  }
  if (condition.startsWith('gte.')) {
    return String(value ?? '') >= condition.slice(4);
  }
  if (condition.startsWith('lte.')) {
    return String(value ?? '') <= condition.slice(4);
  }
  if (condition.startsWith('in.')) {
    const allowed = new Set(parseInValues(condition.slice(3)));
    return allowed.has(String(value ?? ''));
  }
  return true;
}

function sortByOrder<T extends Record<string, unknown>>(rows: T[], orderParam: string | null): T[] {
  if (!orderParam) return rows;
  const [column, dir] = orderParam.split('.');
  const factor = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const va = String(a[column] ?? '');
    const vb = String(b[column] ?? '');
    return va.localeCompare(vb) * factor;
  });
}

function getFilters(url: URL, exclude: string[] = ['select', 'order', 'on_conflict']): Array<[string, string]> {
  const excluded = new Set(exclude);
  const filters: Array<[string, string]> = [];
  for (const key of new Set(url.searchParams.keys())) {
    if (excluded.has(key)) continue;
    for (const val of url.searchParams.getAll(key)) {
      filters.push([key, val]);
    }
  }
  return filters;
}

function applyFlatFilters<T extends Record<string, unknown>>(
  rows: T[],
  filters: Array<[string, string]>,
): T[] {
  return rows.filter((row) =>
    filters.every(([key, cond]) => {
      if (key.includes('.')) return true;
      return matchesCondition(row[key], cond);
    }),
  );
}

async function jsonResponse(
  route: Route,
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers,
    body: JSON.stringify(data),
  });
}

async function sendRestRows(route: Route, rows: unknown[], acceptHeader: string | undefined) {
  const wantsSingle = acceptHeader?.includes('application/vnd.pgrst.object+json') ?? false;
  if (wantsSingle) {
    if (rows.length !== 1) {
      await jsonResponse(
        route,
        { code: 'PGRST116', message: 'The result contains 0 rows' },
        406,
      );
      return;
    }
    await jsonResponse(route, rows[0]);
    return;
  }
  await jsonResponse(route, rows);
}

export interface SupabaseMockHandle {
  state: MockDbState;
}

export async function installSupabaseMock(
  page: Page,
  overrides: Partial<MockDbState> = {},
): Promise<SupabaseMockHandle> {
  const state = createDefaultMockState(overrides);
  const revokedTokens = new Set<string>();
  let idCounter = 100;
  let deviceCodeCounter = 100;
  let schoolCodeCounter = 100;

  const nextId = (prefix: string) => {
    idCounter += 1;
    return `${prefix}-${idCounter}`;
  };

  // Safety net: never allow tests to hit a real remote Supabase project
  await page.route('**/*.supabase.co/**', async (route) => {
    await route.abort('blockedbyclient');
  });

  await page.route(`${MOCK_SUPABASE_URL}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method().toUpperCase();
    const path = url.pathname;
    const headers = request.headers();

    const parseBody = (): Record<string, unknown> => {
      const raw = request.postData();
      if (!raw) return {};
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return (parsed[0] as Record<string, unknown>) ?? {};
        }
        return (parsed as Record<string, unknown>) ?? {};
      } catch {
        return {};
      }
    };

    const parseBodyRows = (): Array<Record<string, unknown>> => {
      const raw = request.postData();
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return parsed as Array<Record<string, unknown>>;
        }
        return [parsed as Record<string, unknown>];
      } catch {
        return [];
      }
    };

    // ==================== AUTH ====================
    if (path.startsWith('/auth/v1/')) {
      if (path === '/auth/v1/token' && method === 'POST') {
        const grantType = url.searchParams.get('grant_type');
        const body = parseBody();

        if (grantType === 'password') {
          const email = String(body.email ?? '').trim().toLowerCase();
          const password = String(body.password ?? '');
          const user = state.authUsers.find(
            (u) => u.email.toLowerCase() === email && u.password === password,
          );
          if (!user) {
            await jsonResponse(
              route,
              {
                error: 'invalid_grant',
                error_description: 'Invalid login credentials',
                msg: 'Invalid login credentials',
              },
              400,
            );
            return;
          }
          await jsonResponse(route, createMockSession(user));
          return;
        }

        if (grantType === 'refresh_token') {
          const refreshToken = String(body.refresh_token ?? '');
          const userId = refreshToken.replace(/^refresh-/, '');
          const user = state.authUsers.find((u) => u.id === userId) ?? state.authUsers[0];
          await jsonResponse(route, createMockSession(user));
          return;
        }
      }

      if (path === '/auth/v1/user' && method === 'GET') {
        const authHeader = headers.authorization ?? '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token || revokedTokens.has(token)) {
          await jsonResponse(route, { message: 'Invalid JWT' }, 401);
          return;
        }
        try {
          const parts = token.split('.');
          if (parts.length !== 3) throw new Error('Malformed JWT');
          const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
          const payload = JSON.parse(payloadJson) as { sub?: string };
          const user = state.authUsers.find((u) => u.id === payload.sub);
          if (!user) {
            await jsonResponse(route, { message: 'User not found' }, 401);
            return;
          }
          await jsonResponse(route, createMockSession(user).user);
          return;
        } catch {
          await jsonResponse(route, { message: 'Invalid JWT' }, 401);
          return;
        }
      }

      if (path === '/auth/v1/logout' && method === 'POST') {
        const authHeader = headers.authorization ?? '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (token) revokedTokens.add(token);
        await route.fulfill({ status: 204, body: '' });
        return;
      }

      await jsonResponse(route, { message: `Unhandled auth endpoint: ${method} ${path}` }, 404);
      return;
    }

    // ==================== RPCs ====================
    if (path.startsWith('/rest/v1/rpc/')) {
      const fnName = path.replace('/rest/v1/rpc/', '');
      const body = parseBody();

      if (fnName === 'create_monitor') {
        const schoolId = String(body.p_school_id ?? '');
        const code = Number(body.p_code);
        const firstName = String(body.p_first_name ?? '').trim();
        const lastName = String(body.p_last_name ?? '').trim();

        const duplicate = state.monitors.some(
          (m) => m.school_id === schoolId && m.code === code,
        );
        if (duplicate) {
          await jsonResponse(
            route,
            { code: '23505', message: 'duplicate key value violates unique constraint' },
            409,
          );
          return;
        }

        const monitorId = nextId('mon');
        const userId = nextId('user-mon');
        state.monitors.push({
          id: monitorId,
          first_name: firstName,
          last_name: lastName,
          code,
          school_id: schoolId,
          created_at: new Date().toISOString(),
        });
        await jsonResponse(route, {
          ok: true,
          monitor_id: monitorId,
          user_id: userId,
          email: `monitor.${code}@llumitaula.local`,
        });
        return;
      }

      if (fnName === 'delete_monitor') {
        const monitorId = String(body.p_monitor_id ?? '');
        state.monitors = state.monitors.filter((m) => m.id !== monitorId);
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'set_child_allergens') {
        const childId = String(body.p_child_id ?? '');
        const allergenIds = (body.p_allergen_ids as string[]) ?? [];
        state.child_allergens = state.child_allergens.filter((ca) => ca.child_id !== childId);
        for (const allergenId of allergenIds) {
          state.child_allergens.push({ child_id: childId, allergen_id: allergenId });
        }
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'get_capability_settings') {
        const schoolId = String(body.p_school_id ?? '');
        const schoolOverrides = state.school_capabilities[schoolId] ?? {};
        const schoolClasses = state.classes.filter((c) => c.school_id === schoolId);
        const rows = [];

        for (const cap of CAPABILITY_KEYS) {
          const hasSchoolOverride = schoolOverrides[cap] !== undefined;
          const schoolValue = hasSchoolOverride ? Boolean(schoolOverrides[cap]) : false;
          rows.push({
            class_id: null,
            capability: cap,
            school_value: schoolValue,
            override_value: null,
            enabled: schoolValue,
            source: hasSchoolOverride ? 'school' : 'default',
          });

          for (const cls of schoolClasses) {
            const classOverride = state.class_capabilities[cls.id]?.[cap];
            const hasClassOverride = classOverride !== undefined;
            rows.push({
              class_id: cls.id,
              capability: cap,
              school_value: schoolValue,
              override_value: hasClassOverride ? classOverride : null,
              enabled: hasClassOverride ? Boolean(classOverride) : schoolValue,
              source: hasClassOverride ? 'class' : hasSchoolOverride ? 'school' : 'default',
            });
          }
        }
        await jsonResponse(route, rows);
        return;
      }

      if (fnName === 'set_school_capability') {
        const schoolId = String(body.p_school_id ?? '');
        const cap = body.p_capability as CapabilityKey;
        const enabled = Boolean(body.p_enabled);
        state.school_capabilities[schoolId] = {
          ...(state.school_capabilities[schoolId] ?? {}),
          [cap]: enabled,
        };
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'set_class_capability') {
        const classId = String(body.p_class_id ?? '');
        const cap = body.p_capability as CapabilityKey;
        const enabled = Boolean(body.p_enabled);
        state.class_capabilities[classId] = {
          ...(state.class_capabilities[classId] ?? {}),
          [cap]: enabled,
        };
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'reset_class_capability') {
        const classId = String(body.p_class_id ?? '');
        const cap = body.p_capability as CapabilityKey;
        if (state.class_capabilities[classId]) {
          delete state.class_capabilities[classId][cap];
        }
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'get_school_supervisor_assignments') {
        const schoolId = String(body.p_school_id ?? '');
        const rows = state.supervisors.map((sup) => ({
          supervisor_id: sup.supervisor_id,
          full_name: sup.full_name,
          active: sup.active,
          assigned: sup.assigned_school_ids.includes(schoolId),
        }));
        await jsonResponse(route, rows);
        return;
      }

      if (fnName === 'set_school_supervisor_assignment') {
        const schoolId = String(body.p_school_id ?? '');
        const supervisorId = String(body.p_supervisor_id ?? '');
        const assigned = Boolean(body.p_assigned);
        const sup = state.supervisors.find((s) => s.supervisor_id === supervisorId);
        if (sup) {
          if (assigned && !sup.assigned_school_ids.includes(schoolId)) {
            sup.assigned_school_ids.push(schoolId);
          } else if (!assigned) {
            sup.assigned_school_ids = sup.assigned_school_ids.filter((id) => id !== schoolId);
          }
        }
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'generate_device_config_code') {
        deviceCodeCounter += 1;
        await jsonResponse(route, `DEV${deviceCodeCounter}`);
        return;
      }

      if (fnName === 'get_device_claims') {
        const deviceId = String(body.p_device_id ?? '');
        const rows = state.device_claims
          .filter((c) => c.device_id === deviceId)
          .map(({ id, device_identifier, claimed_at }) => ({
            id,
            device_identifier,
            claimed_at,
          }));
        await jsonResponse(route, rows);
        return;
      }

      if (fnName === 'get_school_registration_code') {
        const schoolId = String(body.p_school_id ?? '');
        const found = state.school_registration_codes.filter((r) => r.school_id === schoolId);
        await jsonResponse(route, found);
        return;
      }

      if (fnName === 'upsert_school_registration_code') {
        const schoolId = String(body.p_school_id ?? '');
        const rawCode = body.p_code as string | null;
        const active = body.p_active !== undefined ? Boolean(body.p_active) : true;
        let code = rawCode ? rawCode.trim().toUpperCase() : '';
        if (!code) {
          schoolCodeCounter += 1;
          code = `AUTO-${schoolCodeCounter}`;
        }

        const duplicate = state.school_registration_codes.some(
          (r) => r.school_id !== schoolId && r.code === code,
        );
        if (duplicate) {
          await jsonResponse(
            route,
            { code: '23505', message: 'duplicate key value violates unique constraint' },
            409,
          );
          return;
        }

        const nowIso = new Date().toISOString();
        const existing = state.school_registration_codes.find((r) => r.school_id === schoolId);
        if (existing) {
          existing.code = code;
          existing.active = active;
          existing.updated_at = nowIso;
          existing.rotated_at = nowIso;
          await jsonResponse(route, [existing]);
        } else {
          const created: MockSchoolRegistrationCode = {
            school_id: schoolId,
            code,
            active,
            created_at: nowIso,
            updated_at: nowIso,
            rotated_at: nowIso,
          };
          state.school_registration_codes.push(created);
          await jsonResponse(route, [created]);
        }
        return;
      }

      if (fnName === 'set_school_registration_code_active') {
        const schoolId = String(body.p_school_id ?? '');
        const active = Boolean(body.p_active);
        const existing = state.school_registration_codes.find((r) => r.school_id === schoolId);
        if (!existing) {
          await jsonResponse(route, []);
          return;
        }
        existing.active = active;
        existing.updated_at = new Date().toISOString();
        await jsonResponse(route, [existing]);
        return;
      }

      if (fnName === 'get_school_children_family_summary') {
        const schoolId = String(body.p_school_id ?? '');
        const schoolClassIds = new Set(
          state.classes.filter((c) => c.school_id === schoolId).map((c) => c.id),
        );
        const schoolChildren = state.children.filter((c) => schoolClassIds.has(c.class_id));
        const summaries = schoolChildren.map((child) => ({
          child_id: child.id,
          linked_parents_count: state.linked_parents.filter((lp) => lp.child_id === child.id).length,
          pending_invitations_count: state.parent_invitations.filter(
            (inv) => inv.child_id === child.id && inv.status === 'pending',
          ).length,
          consumed_invitations_count: state.parent_invitations.filter(
            (inv) => inv.child_id === child.id && inv.status === 'consumed',
          ).length,
        }));
        await jsonResponse(route, summaries);
        return;
      }

      if (fnName === 'get_child_family_access') {
        const childId = String(body.p_child_id ?? '');
        const invitations = state.parent_invitations
          .filter((inv) => inv.child_id === childId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        const linked_parents = state.linked_parents
          .filter((lp) => lp.child_id === childId)
          .map(({ child_id: _cid, ...rest }) => {
            void _cid;
            return rest;
          });
        await jsonResponse(route, { invitations, linked_parents });
        return;
      }

      if (fnName === 'issue_parent_invitation') {
        const childId = String(body.p_child_id ?? '');
        const slotLabel = String(body.p_slot_label ?? '').trim();
        const ttlDays = Number(body.p_ttl_days ?? 14);
        const child = state.children.find((c) => c.id === childId);
        const cls = state.classes.find((c) => c.id === child?.class_id);
        const schoolId = cls?.school_id ?? 'school-1';
        const now = new Date();
        const nowIso = now.toISOString();
        const expiresIso = new Date(now.getTime() + ttlDays * 86400 * 1000).toISOString();

        let invalidatedCount = 0;
        for (const inv of state.parent_invitations) {
          if (
            inv.child_id === childId &&
            inv.status === 'pending' &&
            inv.slot_label.trim().toLowerCase() === slotLabel.toLowerCase()
          ) {
            inv.status = 'revoked';
            inv.revoked_at = nowIso;
            invalidatedCount += 1;
          }
        }

        const id = nextId('inv');
        const codeSuffix = String(idCounter).padStart(4, '2');
        const code = `FAM-${codeSuffix}AB`;
        const created: MockParentInvitation = {
          id,
          school_id: schoolId,
          child_id: childId,
          slot_label: slotLabel,
          status: 'pending',
          expires_at: expiresIso,
          created_at: nowIso,
          consumed_at: null,
          consumed_by_email: null,
          revoked_at: null,
          link_revoked_at: null,
        };
        state.parent_invitations.push(created);

        await jsonResponse(route, [
          {
            id,
            school_id: schoolId,
            child_id: childId,
            slot_label: slotLabel,
            code,
            status: 'pending',
            expires_at: expiresIso,
            created_at: nowIso,
            invalidated_count: invalidatedCount,
          },
        ]);
        return;
      }

      if (fnName === 'revoke_parent_invitation') {
        const invitationId = String(body.p_invitation_id ?? '');
        const inv = state.parent_invitations.find((i) => i.id === invitationId);
        if (!inv) {
          await jsonResponse(route, []);
          return;
        }
        inv.status = 'revoked';
        inv.revoked_at = new Date().toISOString();
        await jsonResponse(route, [
          { id: inv.id, status: inv.status, revoked_at: inv.revoked_at },
        ]);
        return;
      }

      if (fnName === 'revoke_parent_child_link') {
        const childId = String(body.p_child_id ?? '');
        const parentId = String(body.p_parent_id ?? '');
        const link = state.linked_parents.find(
          (lp) => lp.child_id === childId && lp.parent_id === parentId,
        );
        state.linked_parents = state.linked_parents.filter(
          (lp) => !(lp.child_id === childId && lp.parent_id === parentId),
        );
        if (link) {
          const nowIso = new Date().toISOString();
          for (const inv of state.parent_invitations) {
            if (
              inv.child_id === childId &&
              inv.status === 'consumed' &&
              inv.consumed_by_email === link.email
            ) {
              inv.link_revoked_at = nowIso;
            }
          }
        }
        await jsonResponse(route, null);
        return;
      }

      if (fnName === 'save_menu_with_schools') {
        const menuId = body.p_menu_id ? String(body.p_menu_id) : null;
        const pMenu = (body.p_menu ?? {}) as Record<string, unknown>;
        const schoolIds = (body.p_school_ids as string[]) ?? [];
        const date = String(body.p_date ?? '');

        let targetId = menuId;
        if (targetId) {
          const existing = state.menus.find((m) => m.id === targetId);
          if (existing) {
            existing.type = String(pMenu.type ?? existing.type);
            existing.first_course = String(pMenu.first_course ?? '');
            existing.second_course = String(pMenu.second_course ?? '');
            existing.side = (pMenu.side as string | null) ?? null;
            existing.salad = (pMenu.salad as string | null) ?? null;
            existing.dessert = (pMenu.dessert as string | null) ?? null;
          }
          state.menus_schools = state.menus_schools.filter(
            (ms) => !(ms.menu_id === targetId && ms.date === date),
          );
        } else {
          targetId = nextId('menu');
          state.menus.push({
            id: targetId,
            type: String(pMenu.type ?? 'normal'),
            first_course: String(pMenu.first_course ?? ''),
            second_course: String(pMenu.second_course ?? ''),
            side: (pMenu.side as string | null) ?? null,
            salad: (pMenu.salad as string | null) ?? null,
            dessert: (pMenu.dessert as string | null) ?? null,
          });
        }

        for (const schoolId of schoolIds) {
          state.menus_schools.push({
            id: nextId('ms'),
            menu_id: targetId,
            school_id: schoolId,
            date,
          });
        }

        await jsonResponse(route, targetId);
        return;
      }

      if (fnName === 'save_special_menus') {
        const schoolIds = (body.p_school_ids as string[]) ?? [];
        const date = String(body.p_date ?? '');
        const pMenus = (body.p_menus as Array<Record<string, unknown>>) ?? [];

        const schoolKey = [...new Set(schoolIds)].sort().join('|');
        // Find existing special menus on that date matching exact schoolIds set
        const candidateSpecialIds = new Set(
          state.menus.filter((m) => m.type !== 'normal').map((m) => m.id),
        );
        const matchingSpecialIds = new Set<string>();
        for (const menuId of candidateSpecialIds) {
          const assignedSchools = state.menus_schools
            .filter((ms) => ms.menu_id === menuId && ms.date === date)
            .map((ms) => ms.school_id)
            .sort()
            .join('|');
          if (assignedSchools === schoolKey) {
            matchingSpecialIds.add(menuId);
          }
        }

        state.menus_schools = state.menus_schools.filter(
          (ms) => !(ms.date === date && matchingSpecialIds.has(ms.menu_id)),
        );
        state.menus = state.menus.filter((m) => !matchingSpecialIds.has(m.id));

        const createdIds: string[] = [];
        for (const item of pMenus) {
          const id = nextId('smenu');
          state.menus.push({
            id,
            type: String(item.type ?? ''),
            first_course: String(item.first_course ?? ''),
            second_course: String(item.second_course ?? ''),
            side: (item.side as string | null) ?? null,
            salad: (item.salad as string | null) ?? null,
            dessert: (item.dessert as string | null) ?? null,
          });
          for (const schoolId of schoolIds) {
            state.menus_schools.push({
              id: nextId('ms'),
              menu_id: id,
              school_id: schoolId,
              date,
            });
          }
          createdIds.push(id);
        }

        await jsonResponse(route, createdIds);
        return;
      }

      await jsonResponse(route, { message: `Unhandled RPC: ${fnName}` }, 404);
      return;
    }

    // ==================== REST TABLES ====================
    if (path.startsWith('/rest/v1/')) {
      const table = path.replace('/rest/v1/', '');
      const filters = getFilters(url);
      const orderParam = url.searchParams.get('order');
      const acceptHeader = headers.accept;

      if (table === 'schools') {
        if (method === 'GET') {
          const filtered = sortByOrder(applyFlatFilters(state.schools, filters), orderParam);
          await sendRestRows(route, filtered, acceptHeader);
          return;
        }
        if (method === 'POST') {
          const createdRows: MockSchool[] = [];
          for (const body of parseBodyRows()) {
            const created: MockSchool = {
              id: nextId('school'),
              name: String(body.name ?? ''),
            };
            state.schools.push(created);
            createdRows.push(created);
          }
          await sendRestRows(route, createdRows, acceptHeader);
          return;
        }
        if (method === 'PATCH') {
          const body = parseBody();
          const matched = applyFlatFilters(state.schools, filters);
          for (const row of matched) {
            if (body.name !== undefined) row.name = String(body.name);
          }
          await sendRestRows(route, matched, acceptHeader);
          return;
        }
        if (method === 'DELETE') {
          const toDelete = applyFlatFilters(state.schools, filters);
          const deleteIds = new Set(toDelete.map((s) => s.id));
          state.schools = state.schools.filter((s) => !deleteIds.has(s.id));
          await jsonResponse(route, toDelete.map((s) => ({ id: s.id })));
          return;
        }
      }

      if (table === 'classes') {
        if (method === 'GET') {
          const filtered = sortByOrder(applyFlatFilters(state.classes, filters), orderParam);
          await sendRestRows(route, filtered, acceptHeader);
          return;
        }
        if (method === 'POST') {
          const createdRows: MockClass[] = [];
          for (const body of parseBodyRows()) {
            const created: MockClass = {
              id: nextId('class'),
              name: String(body.name ?? ''),
              school_id: String(body.school_id ?? ''),
              is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
            };
            state.classes.push(created);
            createdRows.push(created);
          }
          await sendRestRows(route, createdRows, acceptHeader);
          return;
        }
        if (method === 'PATCH') {
          const body = parseBody();
          const matched = applyFlatFilters(state.classes, filters);
          for (const row of matched) {
            if (body.name !== undefined) row.name = String(body.name);
            if (body.is_active !== undefined) row.is_active = Boolean(body.is_active);
          }
          await sendRestRows(route, matched, acceptHeader);
          return;
        }
        if (method === 'DELETE') {
          const toDelete = applyFlatFilters(state.classes, filters);
          const deleteIds = new Set(toDelete.map((c) => c.id));
          state.classes = state.classes.filter((c) => !deleteIds.has(c.id));
          await jsonResponse(route, toDelete);
          return;
        }
      }

      if (table === 'monitors') {
        if (method === 'GET') {
          let rows = state.monitors.map((m) => ({
            ...m,
            monitors_schools: [{ school_id: m.school_id }],
          }));
          rows = applyFlatFilters(rows, filters);
          for (const [key, cond] of filters) {
            if (key === 'monitors_schools.school_id') {
              rows = rows.filter((m) => matchesCondition(m.school_id, cond));
            }
          }
          rows = sortByOrder(rows, orderParam);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
        if (method === 'PATCH') {
          const body = parseBody();
          const matched = applyFlatFilters(state.monitors, filters);
          for (const row of matched) {
            if (body.first_name !== undefined) row.first_name = String(body.first_name);
            if (body.last_name !== undefined) row.last_name = String(body.last_name);
          }
          await sendRestRows(
            route,
            matched.map(({ id, first_name, last_name, created_at }) => ({
              id,
              first_name,
              last_name,
              created_at,
            })),
            acceptHeader,
          );
          return;
        }
      }

      if (table === 'children') {
        if (method === 'GET') {
          const selectParam = url.searchParams.get('select') ?? '';
          const requiresAllergens = selectParam.includes('child_allergens!inner');
          const needsSchools = selectParam.includes('schools(');

          let enriched = state.children.map((child) => {
            const cls = state.classes.find((c) => c.id === child.class_id) ?? null;
            const school = cls ? state.schools.find((s) => s.id === cls.school_id) ?? null : null;
            const childAllergens = state.child_allergens
              .filter((ca) => ca.child_id === child.id)
              .map((ca) => {
                const alg = state.allergens.find((a) => a.id === ca.allergen_id);
                return {
                  allergen_id: ca.allergen_id,
                  allergens: alg ? { id: alg.id, name: alg.name } : { id: ca.allergen_id, name: '' },
                };
              });

            return {
              ...child,
              classes: cls
                ? {
                    id: cls.id,
                    name: cls.name,
                    school_id: cls.school_id,
                    ...(needsSchools ? { schools: school } : {}),
                  }
                : null,
              child_allergens: childAllergens,
            };
          });

          if (requiresAllergens) {
            enriched = enriched.filter((c) => c.child_allergens.length > 0);
          }

          enriched = applyFlatFilters(enriched, filters);
          for (const [key, cond] of filters) {
            if (key === 'classes.school_id') {
              enriched = enriched.filter((c) => matchesCondition(c.classes?.school_id, cond));
            }
          }
          enriched = sortByOrder(enriched, orderParam);
          await sendRestRows(route, enriched, acceptHeader);
          return;
        }
        if (method === 'POST') {
          const createdRows: MockChild[] = [];
          for (const body of parseBodyRows()) {
            const created: MockChild = {
              id: nextId('child'),
              first_name: String(body.first_name ?? ''),
              last_name: String(body.last_name ?? ''),
              class_id: String(body.class_id ?? ''),
              is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
              created_at: new Date().toISOString(),
            };
            state.children.push(created);
            createdRows.push(created);
          }
          await sendRestRows(route, createdRows, acceptHeader);
          return;
        }
        if (method === 'PATCH') {
          const body = parseBody();
          const matched = applyFlatFilters(state.children, filters);
          for (const row of matched) {
            if (body.first_name !== undefined) row.first_name = String(body.first_name);
            if (body.last_name !== undefined) row.last_name = String(body.last_name);
            if (body.class_id !== undefined) row.class_id = String(body.class_id);
            if (body.is_active !== undefined) row.is_active = Boolean(body.is_active);
          }
          await sendRestRows(route, matched, acceptHeader);
          return;
        }
        if (method === 'DELETE') {
          const toDelete = applyFlatFilters(state.children, filters);
          const deleteIds = new Set(toDelete.map((c) => c.id));
          state.children = state.children.filter((c) => !deleteIds.has(c.id));
          await jsonResponse(route, toDelete);
          return;
        }
      }

      if (table === 'child_lunch_days') {
        if (method === 'GET') {
          const rows = applyFlatFilters(state.child_lunch_days, filters);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
        if (method === 'POST') {
          const body = parseBody();
          const childId = String(body.child_id ?? '');
          const schoolId = String(body.school_id ?? '');
          const weekdays = (body.weekdays as number[]) ?? [];
          const existing = state.child_lunch_days.find(
            (r) => r.child_id === childId && r.school_id === schoolId,
          );
          if (existing) {
            existing.weekdays = weekdays;
            await sendRestRows(route, [existing], acceptHeader);
          } else {
            const created: MockChildLunchDays = { child_id: childId, school_id: schoolId, weekdays };
            state.child_lunch_days.push(created);
            await sendRestRows(route, [created], acceptHeader);
          }
          return;
        }
        if (method === 'DELETE') {
          const toDelete = applyFlatFilters(state.child_lunch_days, filters);
          const deleteKeys = new Set(toDelete.map((r) => `${r.child_id}:${r.school_id}`));
          state.child_lunch_days = state.child_lunch_days.filter(
            (r) => !deleteKeys.has(`${r.child_id}:${r.school_id}`),
          );
          await jsonResponse(route, toDelete);
          return;
        }
      }

      if (table === 'allergens') {
        if (method === 'GET') {
          const rows = sortByOrder(applyFlatFilters(state.allergens, filters), orderParam);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
        if (method === 'POST') {
          const createdRows: MockAllergen[] = [];
          for (const body of parseBodyRows()) {
            const created: MockAllergen = {
              id: nextId('alg'),
              name: String(body.name ?? ''),
            };
            state.allergens.push(created);
            createdRows.push(created);
          }
          await sendRestRows(route, createdRows, acceptHeader);
          return;
        }
        if (method === 'PATCH') {
          const body = parseBody();
          const matched = applyFlatFilters(state.allergens, filters);
          for (const row of matched) {
            if (body.name !== undefined) row.name = String(body.name);
          }
          await sendRestRows(route, matched, acceptHeader);
          return;
        }
        if (method === 'DELETE') {
          const toDelete = applyFlatFilters(state.allergens, filters);
          const deleteIds = new Set(toDelete.map((a) => a.id));
          state.allergens = state.allergens.filter((a) => !deleteIds.has(a.id));
          state.child_allergens = state.child_allergens.filter((ca) => !deleteIds.has(ca.allergen_id));
          await jsonResponse(route, toDelete);
          return;
        }
      }

      if (table === 'incidents') {
        if (method === 'GET') {
          let rows = state.incidents.map((inc) => {
            const child = state.children.find((c) => c.id === inc.child_id);
            const cls = child ? state.classes.find((cl) => cl.id === child.class_id) : undefined;
            return {
              ...inc,
              children: child
                ? {
                    first_name: child.first_name,
                    last_name: child.last_name,
                    classes: cls ? { school_id: cls.school_id } : undefined,
                  }
                : null,
            };
          });
          rows = applyFlatFilters(rows, filters);
          for (const [key, cond] of filters) {
            if (key === 'children.classes.school_id') {
              rows = rows.filter((r) => matchesCondition(r.children?.classes?.school_id, cond));
            }
          }
          rows = sortByOrder(rows, orderParam);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
      }

      if (table === 'devices') {
        if (method === 'GET') {
          const rows = sortByOrder(applyFlatFilters(state.devices, filters), orderParam);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
        if (method === 'POST') {
          const createdRows: MockDevice[] = [];
          for (const body of parseBodyRows()) {
            const created: MockDevice = {
              id: nextId('dev'),
              school_id: String(body.school_id ?? ''),
              name: String(body.name ?? ''),
              active: true,
              last_seen_at: null,
              created_at: new Date().toISOString(),
              revoked_at: null,
            };
            state.devices.push(created);
            createdRows.push(created);
          }
          await sendRestRows(route, createdRows, acceptHeader);
          return;
        }
        if (method === 'PATCH') {
          const body = parseBody();
          const matched = applyFlatFilters(state.devices, filters);
          for (const row of matched) {
            if (body.name !== undefined) row.name = String(body.name);
            if (body.active !== undefined) row.active = Boolean(body.active);
            if (body.revoked_at !== undefined) row.revoked_at = body.revoked_at as string | null;
          }
          await sendRestRows(route, matched, acceptHeader);
          return;
        }
        if (method === 'DELETE') {
          const toDelete = applyFlatFilters(state.devices, filters);
          const deleteIds = new Set(toDelete.map((d) => d.id));
          state.devices = state.devices.filter((d) => !deleteIds.has(d.id));
          state.device_claims = state.device_claims.filter((c) => !deleteIds.has(c.device_id));
          await jsonResponse(route, toDelete.map((d) => ({ id: d.id })));
          return;
        }
      }

      if (table === 'daily_attendance') {
        if (method === 'GET') {
          const rows = sortByOrder(applyFlatFilters(state.daily_attendance, filters), orderParam);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
      }

      if (table === 'users') {
        if (method === 'GET') {
          const rows = applyFlatFilters(state.users, filters);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
      }

      if (table === 'menus_schools') {
        if (method === 'GET') {
          const rows = applyFlatFilters(state.menus_schools, filters);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
      }

      if (table === 'menus') {
        if (method === 'GET') {
          const selectParam = url.searchParams.get('select') ?? '';
          const requiresMenusSchoolsInner = selectParam.includes('menus_schools!inner');
          const includesSchools = selectParam.includes('schools(');

          let rows = state.menus.map((menu) => {
            const links = state.menus_schools
              .filter((ms) => ms.menu_id === menu.id)
              .filter((ms) => {
                for (const [key, cond] of filters) {
                  if (key === 'menus_schools.date') {
                    return matchesCondition(ms.date, cond);
                  }
                }
                return true;
              })
              .map((ms) => {
                const school = state.schools.find((s) => s.id === ms.school_id) ?? null;
                return {
                  id: ms.id,
                  menu_id: ms.menu_id,
                  school_id: ms.school_id,
                  date: ms.date,
                  ...(includesSchools ? { schools: school } : {}),
                };
              });

            return {
              ...menu,
              menus_schools: links,
            };
          });

          if (requiresMenusSchoolsInner) {
            rows = rows.filter((m) => m.menus_schools.length > 0);
          }

          rows = applyFlatFilters(rows, filters);
          await sendRestRows(route, rows, acceptHeader);
          return;
        }
      }

      await jsonResponse(route, { message: `Unhandled REST table: ${method} ${table}` }, 404);
      return;
    }

    await jsonResponse(route, { message: `Unhandled route: ${method} ${path}` }, 404);
  });

  return { state };
}
