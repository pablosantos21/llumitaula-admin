import { test, expect } from './fixtures';

test.describe('Autenticación y control de acceso por rol', () => {
  test('redirige a /login al visitar rutas protegidas sin sesión', async ({ page, mockApi }) => {
    void mockApi;

    for (const path of ['/', '/select-school', '/menus', '/school/school-1/monitors']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByText('Catering Admin')).toBeVisible();
    }
  });

  test('muestra error con credenciales incorrectas', async ({ page, mockApi }) => {
    void mockApi;

    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@llumitaula.test');
    await page.getByLabel('Contraseña').fill('clave-erronea');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page.getByText('Credenciales incorrectas')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('permite iniciar y cerrar sesión como admin desde selector y sidebar', async ({ page, mockApi }) => {
    void mockApi;

    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@llumitaula.test');
    await page.getByLabel('Contraseña').fill('password123');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).toHaveURL(/\/select-school$/);
    await expect(page.getByText('Hola, admin')).toBeVisible();

    // Logout from SelectSchoolPage
    await page.getByRole('button', { name: 'Salir' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Navigating again after logout must still require login
    await page.goto('/select-school');
    await expect(page).toHaveURL(/\/login$/);

    // Login again and logout from DashboardLayout sidebar
    await page.getByLabel('Email').fill('admin@llumitaula.test');
    await page.getByLabel('Contraseña').fill('password123');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL(/\/select-school$/);

    await page.getByText('CEIP Sol').click();
    await expect(page).toHaveURL(/\/school\/school-1\/monitors$/);
    await page.locator('aside').getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('restringe rutas y acciones al rol monitor', async ({ page, authenticateAs }) => {
    await authenticateAs('monitor');

    await page.goto('/select-school');
    await expect(page.getByText('Hola, monitor')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gestionar Menús' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Añadir nuevo colegio' })).toHaveCount(0);

    await page.goto('/menus');
    await expect(page).toHaveURL(/\/select-school$/);

    await page.goto('/school/school-1/monitors');
    await expect(page).toHaveURL(/\/select-school$/);
  });

  test('permite acceso de supervisor a colegios, aulas y menús pero oculta administración global', async ({ page, authenticateAs }) => {
    await authenticateAs('supervisor');

    await page.goto('/select-school');
    await expect(page.getByText('Hola, supervisor')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gestionar Menús' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Añadir nuevo colegio' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Eliminar / })).toHaveCount(0);

    await page.goto('/school/school-1/classes');
    await expect(page.getByRole('heading', { name: 'CEIP Sol' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Capacidades del colegio' })).toBeVisible();
    await expect(page.getByText('Supervisores asignados')).toHaveCount(0);

    await page.goto('/menus');
    await expect(page.getByRole('main').getByRole('heading', { name: 'Gestión de Menús' })).toBeVisible();
  });
});
