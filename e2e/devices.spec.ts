import { test, expect } from './fixtures';

test.describe('Dispositivos del colegio', () => {
  test.beforeEach(async ({ authenticateAs, page }) => {
    await authenticateAs('admin');
    await page.goto('/school/school-1/devices');
    await expect(page.getByRole('heading', { name: 'Dispositivos' })).toBeVisible();
  });

  test('crea dispositivo mostrando código de configuración, renombra, regenera código, consulta historial, revoca y elimina', async ({ page }) => {
    await expect(page.getByText('Tablet Comedor 1')).toBeVisible();
    await expect(page.getByText('Tablet Comedor 2')).toBeVisible();

    // Crear dispositivo -> abre modal con código de 6 caracteres
    await page.getByRole('button', { name: 'Nuevo dispositivo' }).click();
    await expect(page.getByRole('heading', { name: 'Nuevo dispositivo' })).toBeVisible();
    await page.getByLabel('Nombre').fill('Tablet Cocina');
    await page.getByRole('button', { name: 'Crear dispositivo' }).click();

    await expect(page.getByRole('heading', { name: 'Código de configuración' })).toBeVisible();
    await expect(page.getByText('DEV101')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByText('Tablet Cocina')).toBeVisible();

    // Renombrar dispositivo
    const kitchenRow = page.locator('tbody tr', { hasText: 'Tablet Cocina' });
    await kitchenRow.getByTitle('Renombrar').click();
    await expect(page.getByRole('heading', { name: 'Renombrar dispositivo' })).toBeVisible();
    await page.getByLabel('Nombre').fill('Tablet Cocina Principal');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Tablet Cocina Principal')).toBeVisible();

    // Regenerar código
    const renamedRow = page.locator('tbody tr', { hasText: 'Tablet Cocina Principal' });
    await renamedRow.getByTitle('Regenerar código').click();
    await expect(page.getByRole('heading', { name: 'Código de configuración' })).toBeVisible();
    await expect(page.getByText('DEV102')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // Ver historial con claims (Tablet Comedor 1) y sin claims (Tablet Cocina Principal)
    const tablet1Row = page.locator('tbody tr', { hasText: 'Tablet Comedor 1' });
    await tablet1Row.getByTitle('Ver historial').click();
    await expect(page.getByRole('heading', { name: 'Historial de Tablet Comedor 1' })).toBeVisible();
    await expect(page.getByText('iPad-Comedor-A1')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    await renamedRow.getByTitle('Ver historial').click();
    await expect(
      page.getByText('Todavía no hay vinculaciones registradas para este dispositivo.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // Revocar dispositivo
    await renamedRow.getByTitle('Revocar').click();
    await expect(page.getByRole('heading', { name: 'Revocar dispositivo' })).toBeVisible();
    await page.getByRole('button', { name: 'Revocar dispositivo' }).click();
    await expect(renamedRow.getByText('Revocado')).toBeVisible();
    await expect(renamedRow.getByTitle('Regenerar código')).toBeDisabled();
    await expect(renamedRow.getByTitle('Revocar')).toBeDisabled();

    // Eliminar dispositivo
    await renamedRow.getByTitle('Eliminar').click();
    await expect(page.getByRole('heading', { name: 'Eliminar dispositivo' })).toBeVisible();
    await page.getByRole('button', { name: 'Eliminar dispositivo' }).click();
    await expect(page.getByText('Tablet Cocina Principal')).toHaveCount(0);
  });
});
