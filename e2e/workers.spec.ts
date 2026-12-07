import { test, expect } from './fixtures';

test.describe('Trabajadores (Monitores)', () => {
  test.beforeEach(async ({ authenticateAs, page }) => {
    await authenticateAs('admin');
    await page.goto('/school/school-1/monitors');
    await expect(page.getByRole('heading', { name: 'Trabajadores' })).toBeVisible();
  });

  test('muestra los monitores existentes y valida creación con PIN corto o duplicado', async ({ page }) => {
    await expect(page.getByText('Ana García')).toBeVisible();
    await expect(page.getByText('Luis Pérez')).toBeVisible();

    await page.getByRole('button', { name: 'Nuevo Monitor' }).click();
    await expect(page.getByRole('heading', { name: 'Añadir nuevo monitor' })).toBeVisible();

    // Validación de PIN demasiado corto
    await page.getByLabel('Nombre').fill('Marta');
    await page.getByLabel('Apellidos').fill('Sánchez');
    await page.getByLabel('Código de Acceso (PIN)').fill('12');
    await page.getByRole('button', { name: 'Crear monitor' }).click();
    await expect(page.getByText('El código debe tener entre 3 y 4 dígitos numéricos.')).toBeVisible();

    // Validación de PIN duplicado en la escuela (1234 pertenece a Ana García)
    await page.getByLabel('Código de Acceso (PIN)').fill('1234');
    await page.getByRole('button', { name: 'Crear monitor' }).click();
    await expect(page.getByText('Ese código ya está en uso en esta escuela.')).toBeVisible();

    // Creación válida
    await page.getByLabel('Código de Acceso (PIN)').fill('5678');
    await page.getByRole('button', { name: 'Crear monitor' }).click();

    await expect(page.getByRole('heading', { name: 'Añadir nuevo monitor' })).toHaveCount(0);
    await expect(page.getByText('Marta Sánchez')).toBeVisible();
  });

  test('permite editar el nombre y apellidos de un trabajador existente', async ({ page }) => {
    const anaRow = page.locator('tbody tr', { hasText: 'Ana García' });
    await anaRow.getByTitle('Editar').click();

    await expect(page.getByRole('heading', { name: 'Editar trabajador' })).toBeVisible();
    await page.getByLabel('Nombre').fill('Ana María');
    await page.getByLabel('Apellidos').fill('García Torres');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByRole('heading', { name: 'Editar trabajador' })).toHaveCount(0);
    await expect(page.getByText('Ana María García Torres')).toBeVisible();
    await expect(page.getByText('Ana García', { exact: true })).toHaveCount(0);
  });
});
