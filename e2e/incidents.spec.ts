import { test, expect } from './fixtures';

test.describe('Incidencias del colegio', () => {
  test.beforeEach(async ({ authenticateAs }) => {
    await authenticateAs('admin');
  });

  test('lista las incidencias del colegio y muestra el detalle en modal', async ({ page, mockApi }) => {
    void mockApi;
    await page.goto('/school/school-1/incidences');

    await expect(page.getByRole('heading', { name: 'Registro de Incidencias' })).toBeVisible();
    await expect(page.getByText('Sofía Martínez')).toBeVisible();
    await expect(page.getByText('Lucas Fernández')).toBeVisible();

    const row = page.locator('tbody tr', { hasText: 'Sofía Martínez' });
    await row.getByRole('button', { name: 'Ver detalle' }).click();

    await expect(page.getByRole('heading', { name: 'Detalle de la incidencia' })).toBeVisible();
    await expect(
      page.getByRole('paragraph').filter({
        hasText: 'No quiso tomar el segundo plato durante el servicio de comedor.',
      }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Detalle de la incidencia' })).toHaveCount(0);
  });

  test('muestra el estado vacío cuando un colegio no tiene incidencias', async ({ page, mockApi }) => {
    void mockApi;
    await page.goto('/school/school-2/incidences');

    await expect(page.getByText('No hay incidencias registradas para este colegio.')).toBeVisible();
  });
});
