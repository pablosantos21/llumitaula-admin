import { test, expect } from './fixtures';

test.describe('Colegios y navegación del panel', () => {
  test.beforeEach(async ({ authenticateAs }) => {
    await authenticateAs('admin');
  });

  test('lista colegios, permite crear uno nuevo y eliminar otro', async ({ page }) => {
    await page.goto('/select-school');

    await expect(page.getByRole('heading', { name: 'CEIP Sol' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'CEIP Luna' })).toBeVisible();

    // Crear nuevo colegio
    await page.getByRole('button', { name: 'Añadir nuevo colegio' }).click();
    await expect(page.getByRole('heading', { name: 'Añadir nuevo colegio' })).toBeVisible();
    await page.getByLabel('Nombre del colegio').fill('Colegio Nuevo');
    await page.getByRole('button', { name: 'Crear colegio' }).click();

    await expect(page.getByRole('heading', { name: 'Colegio Nuevo' })).toBeVisible();

    // Eliminar CEIP Luna
    await page.getByRole('heading', { name: 'CEIP Luna' }).hover();
    await page.getByRole('button', { name: 'Eliminar CEIP Luna' }).click();

    await expect(page.getByRole('heading', { name: 'Eliminar colegio' })).toBeVisible();
    await page.getByRole('button', { name: 'Eliminar colegio', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'CEIP Luna' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'CEIP Sol' })).toBeVisible();
  });

  test('navega por todas las secciones del sidebar, persiste el colapso y vuelve al selector', async ({ page }) => {
    await page.goto('/select-school');
    await page.getByRole('heading', { name: 'CEIP Sol' }).click();

    await expect(page).toHaveURL(/\/school\/school-1\/monitors$/);
    await expect(page.locator('aside').getByText('CEIP Sol')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Trabajadores' })).toBeVisible();

    const sections = [
      { link: 'Niños', url: /\/school\/school-1\/children$/, heading: 'Listado de Niños' },
      { link: 'Incidencias', url: /\/school\/school-1\/incidences$/, heading: 'Registro de Incidencias' },
      { link: 'Aulas', url: /\/school\/school-1\/classes$/, heading: 'CEIP Sol' },
      { link: 'Dispositivos', url: /\/school\/school-1\/devices$/, heading: 'Dispositivos' },
      { link: 'Asistencia', url: /\/school\/school-1\/attendance$/, heading: null },
      { link: 'Trabajadores', url: /\/school\/school-1\/monitors$/, heading: 'Trabajadores' },
    ];

    for (const section of sections) {
      await page.locator('aside nav').getByRole('link', { name: section.link }).click();
      await expect(page).toHaveURL(section.url);
      if (section.heading) {
        await expect(page.getByRole('heading', { name: section.heading })).toBeVisible();
      } else {
        await expect(page.getByLabel('Aula')).toBeVisible();
      }
    }

    // Colapsar sidebar y comprobar persistencia tras recarga
    const headerCollapseBtn = page.locator('header').getByRole('button', { name: 'Colapsar menú lateral' });
    await headerCollapseBtn.click();
    await expect(page.locator('header').getByRole('button', { name: 'Expandir menú lateral' })).toBeVisible();

    const storedCollapsed = await page.evaluate(() => localStorage.getItem('dashboard-sidebar-collapsed'));
    expect(storedCollapsed).toBe('true');

    await page.reload();
    await expect(page.locator('header').getByRole('button', { name: 'Expandir menú lateral' })).toBeVisible();

    // Expandir de nuevo y volver al panel
    await page.locator('header').getByRole('button', { name: 'Expandir menú lateral' }).click();
    await expect(page.locator('header').getByRole('button', { name: 'Colapsar menú lateral' })).toBeVisible();

    await page.locator('aside nav').getByRole('link', { name: 'Volver al panel' }).click();
    await expect(page).toHaveURL(/\/select-school$/);
  });
});
