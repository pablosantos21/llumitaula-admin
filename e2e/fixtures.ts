import { test as base, expect } from '@playwright/test';
import {
  getMonthWorkdays,
  installSupabaseMock,
  seedAuthSession,
  stubWindowPrint,
  type MockDbState,
  type SupabaseMockHandle,
  type UserRole,
} from './mocks/supabase';

interface AppFixtures {
  mockApi: SupabaseMockHandle;
  mockOverrides: Partial<MockDbState>;
  authenticateAs: (role?: UserRole) => Promise<void>;
}

export const test = base.extend<AppFixtures>({
  mockOverrides: [{}, { option: true }],

  mockApi: async ({ page, context, mockOverrides }, use) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {
      // Some environments ignore clipboard permissions; ignore safely
    });
    await stubWindowPrint(page);
    const handle = await installSupabaseMock(page, mockOverrides);
    await use(handle);
  },

  authenticateAs: async ({ page, mockApi }, use) => {
    void mockApi;
    const fn = async (role: UserRole = 'admin') => {
      await seedAuthSession(page, role);
    };
    await use(fn);
  },
});

export { expect, getMonthWorkdays };
