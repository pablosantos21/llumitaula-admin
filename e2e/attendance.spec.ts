import { test, expect } from './fixtures';

test.describe('Asistencia mensual', () => {
  test.beforeEach(async ({ authenticateAs, page }) => {
    await authenticateAs('admin');
    await page.goto('/school/school-1/attendance');
    await expect(page.getByLabel('Aula')).toBeVisible();
  });

  test('muestra la cuadrícula mensual, cambia de aula, navega entre meses y muestra aula vacía', async ({ page }) => {
    // Aula inicial: Infantil 3 años (solo alumnos activos)
    await expect(page.getByRole('rowheader', { name: 'Sofía Martínez' })).toBeVisible();
    await expect(page.getByRole('rowheader', { name: 'Mateo López' })).toBeVisible();
    await expect(page.getByRole('rowheader', { name: 'Elena Inactiva' })).toHaveCount(0);

    const sofiaRow = page.locator('tbody tr', { hasText: 'Sofía Martínez' });
    const mateoRow = page.locator('tbody tr', { hasText: 'Mateo López' });
    await expect(sofiaRow.getByLabel('Asistió').first()).toBeVisible();
    await expect(mateoRow.getByLabel('No asistió').first()).toBeVisible();
    await expect(sofiaRow.getByLabel('Día previsto, lista sin confirmar').first()).toBeVisible();

    // Cambiar a Primaria 1º (Lucas Fernández come L, X, V -> tiene días "No previsto")
    await page.getByLabel('Aula').selectOption('class-2');
    const lucasRow = page.locator('tbody tr', { hasText: 'Lucas Fernández' });
    await expect(lucasRow).toBeVisible();
    await expect(lucasRow.getByLabel('Asistió').first()).toBeVisible();
    await expect(lucasRow.getByLabel('No previsto').first()).toBeVisible();

    // Cambiar a Aula Antigua (sin alumnos activos)
    await page.getByLabel('Aula').selectOption('class-3');
    await expect(page.getByText('No hay alumnos activos en esta aula.')).toBeVisible();

    // Volver a Infantil 3 años y navegar al mes anterior / siguiente
    await page.getByLabel('Aula').selectOption('class-1');
    const monthSpan = page.locator('span.capitalize');
    const currentMonthLabel = await monthSpan.textContent();

    await page.getByRole('button', { name: 'Mes anterior' }).click();
    await expect(monthSpan).not.toHaveText(currentMonthLabel ?? '');
    await expect(page.locator('tbody tr', { hasText: 'Sofía Martínez' }).getByLabel('Asistió').first()).toBeVisible();

    await page.getByRole('button', { name: 'Mes siguiente' }).click();
    await expect(monthSpan).toHaveText(currentMonthLabel ?? '');
  });
});
