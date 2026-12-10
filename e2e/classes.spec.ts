import { test, expect } from './fixtures';

test.describe('Aulas, capacidades y supervisores del colegio', () => {
  test.beforeEach(async ({ authenticateAs, page }) => {
    await authenticateAs('admin');
    await page.goto('/school/school-1/classes');
    await expect(page.getByRole('heading', { name: 'CEIP Sol' })).toBeVisible();
  });

  test('permite editar el nombre del colegio, crear, renombrar y activar/desactivar aulas', async ({ page }) => {
    // Editar nombre del colegio
    await page.getByRole('button', { name: 'Editar nombre del colegio' }).click();
    await expect(page.getByRole('heading', { name: 'Editar colegio' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Nombre del colegio' }).fill('CEIP Sol Renovado');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByRole('heading', { name: 'CEIP Sol Renovado' })).toBeVisible();
    await expect(page.locator('aside').getByText('CEIP Sol Renovado')).toBeVisible();

    // Crear nueva aula
    await page.getByRole('button', { name: 'Nueva aula' }).click();
    await page.getByLabel('Nombre del aula').fill('Primaria 2º');
    await page.getByRole('button', { name: 'Crear aula' }).click();
    await expect(page.locator('tbody').getByText('Primaria 2º')).toBeVisible();

    // Editar nombre de aula
    await page.getByRole('button', { name: 'Editar aula Primaria 2º' }).click();
    await page.getByLabel('Nombre del aula').fill('Primaria 2º B');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('tbody').getByText('Primaria 2º B')).toBeVisible();

    // Desactivar y reactivar aula
    const row = page.locator('tbody tr', { hasText: 'Infantil 3 años' });
    await expect(row.getByText('Activa', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Desactivar aula Infantil 3 años' }).click();
    await expect(page.getByRole('heading', { name: 'Desactivar aula' })).toBeVisible();
    await page.getByRole('button', { name: 'Desactivar aula', exact: true }).click();
    await expect(row.getByText('Inactiva', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Activar aula Infantil 3 años' }).click();
    await expect(page.getByRole('heading', { name: 'Activar aula' })).toBeVisible();
    await page.getByRole('button', { name: 'Activar aula', exact: true }).click();
    await expect(row.getByText('Activa', { exact: true })).toBeVisible();
  });

  test('gestiona capacidades a nivel de colegio, overrides por aula y restablecimiento', async ({ page }) => {
    const schoolCheckbox = page.getByRole('checkbox', { name: 'Registros de comidas para familias' });
    await expect(schoolCheckbox).toBeChecked();

    const infantilRow = page.locator('tbody tr', { hasText: 'Infantil 3 años' });
    await expect(infantilRow.getByText('Hereda del colegio · 2/3 activas')).toBeVisible();

    // Cambiar capacidad del colegio a deshabilitada
    await schoolCheckbox.click();
    await expect(schoolCheckbox).not.toBeChecked();
    await expect(infantilRow.getByText('Hereda del colegio · 1/3 activas')).toBeVisible();

    // Abrir modal de capacidades desde el botón de acciones
    await page.getByRole('button', { name: 'Configurar capacidades de Infantil 3 años' }).click();
    await expect(page.getByRole('heading', { name: 'Capacidades · Infantil 3 años' })).toBeVisible();

    const classSelect = page.getByLabel('Registros de comidas para familias en Infantil 3 años');
    await expect(classSelect).toHaveValue('inherit');
    await expect(page.getByText('Heredada del colegio · Deshabilitada').first()).toBeVisible();

    // Sobrescribir capacidad en el aula a Habilitada
    await classSelect.selectOption('enabled');
    await expect(classSelect).toHaveValue('enabled');
    await expect(page.getByText('Configuración propia del aula · Habilitada')).toBeVisible();

    // Cerrar el modal y verificar el resumen compacto en la fila
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(infantilRow.getByText('Comidas familias: Sí')).toBeVisible();
    await expect(infantilRow.getByText('+2 heredadas')).toBeVisible();

    // Reabrir el modal haciendo clic en el resumen de la fila y restablecer herencia
    await infantilRow.getByRole('button', { name: /Comidas familias: Sí/ }).click();
    await expect(page.getByRole('heading', { name: 'Capacidades · Infantil 3 años' })).toBeVisible();
    await page.getByRole('button', { name: 'Restablecer' }).first().click();
    await expect(classSelect).toHaveValue('inherit');
    await expect(page.getByText('Heredada del colegio · Deshabilitada').first()).toBeVisible();

    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(infantilRow.getByText('Hereda del colegio · 1/3 activas')).toBeVisible();
  });

  test('asigna y revoca supervisores en el colegio', async ({ page }) => {
    const carlosCheckbox = page.getByRole('checkbox', { name: 'Asignar Carlos Gil a este colegio' });
    await expect(carlosCheckbox).not.toBeChecked();
    await carlosCheckbox.click();

    const carlosRevokeCheckbox = page.getByRole('checkbox', {
      name: 'Revocar la asignación de Carlos Gil para este colegio',
    });
    await expect(carlosRevokeCheckbox).toBeChecked();

    const martaCheckbox = page.getByRole('checkbox', {
      name: 'Revocar la asignación de Marta Ruiz para este colegio',
    });
    await expect(martaCheckbox).toBeChecked();
    await martaCheckbox.click();

    await expect(
      page.getByRole('checkbox', { name: 'Asignar Marta Ruiz a este colegio' }),
    ).not.toBeChecked();
  });
});
