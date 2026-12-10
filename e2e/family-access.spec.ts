import { test, expect } from './fixtures';

test.describe('Acceso familias y códigos de registro', () => {
  test.beforeEach(async ({ authenticateAs, page }) => {
    await authenticateAs('admin');
    await page.goto('/school/school-1/children');
    await expect(page.getByRole('heading', { name: 'Listado de Niños' })).toBeVisible();
  });

  test('configura, copia, pausa, reactiva y rota el código genérico del colegio', async ({ page }) => {
    await expect(page.getByText('Sin configurar')).toBeVisible();

    await page.getByRole('button', { name: 'Configurar código' }).click();
    await expect(page.getByRole('heading', { name: 'Configurar código del colegio' })).toBeVisible();
    await page.getByLabel('Código legible del centro').fill('ceip-sol-26');
    await page.getByRole('button', { name: 'Guardar código' }).click();

    await expect(page.getByText('CEIP-SOL-26')).toBeVisible();
    await expect(page.getByText('Activo', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Copiar código' }).click();
    await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible();

    await page.getByRole('button', { name: 'Copiar aviso circular' }).click();
    await expect(page.getByRole('button', { name: 'Circular copiada' })).toBeVisible();

    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.getByText('Pausado')).toBeVisible();

    await page.getByRole('button', { name: 'Activar' }).click();
    await expect(page.getByText('Activo', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Editar / Rotar' }).click();
    await page.getByRole('button', { name: 'Rotar automáticamente' }).click();
    await expect(page.getByText('AUTO-101')).toBeVisible();
  });

  test('emite, imprime sin código de centro, reemite y revoca códigos personales, y revoca enlaces vinculados', async ({ page }) => {
    // Configurar primero código del colegio para verificar separación de canales en impresión
    await page.getByRole('button', { name: 'Generar automático' }).click();
    await expect(page.getByText('AUTO-101')).toBeVisible();

    // Abrir acceso familias para Mateo López (sin códigos previos)
    await page.getByRole('button', { name: 'Acceso familias de Mateo López' }).click();
    await expect(page.getByRole('heading', { name: 'Acceso familias · Mateo López' })).toBeVisible();

    await page.getByRole('button', { name: 'Generar código personal' }).click();
    const generatedBox = page.getByRole('region', { name: 'Código personal recién generado' });
    await expect(generatedBox).toBeVisible();
    const personalCode = (await generatedBox.locator('.font-mono').textContent())?.trim() ?? '';
    expect(personalCode).toMatch(/^FAM-/);

    // Abrir carta imprimible y verificar que NO incluye el código genérico del colegio
    await generatedBox.getByRole('button', { name: 'Imprimir carta en mano' }).click();
    const printDialog = page.getByRole('dialog', { name: 'Carta individual con código personal' });
    await expect(printDialog).toBeVisible();
    await expect(printDialog.getByText(personalCode)).toBeVisible();
    await expect(printDialog.getByText('AUTO-101')).toHaveCount(0);
    await printDialog.getByRole('button', { name: 'Imprimir', exact: true }).click();
    await printDialog.getByRole('button', { name: 'Cerrar vista de impresión' }).click();

    // Reemitir código para el mismo slot Tutor 1 -> invalida el anterior
    await page.getByRole('button', { name: 'Tutor 1', exact: true }).click();
    await expect(
      page.getByText('Ya hay un código pendiente para Tutor 1; al emitir uno nuevo quedará invalidado.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Reemitir código personal' }).click();

    await expect(page.getByText('Código pendiente anterior invalidado')).toBeVisible();
    await expect(page.getByText('Historial de códigos personales (2)')).toBeVisible();
    await expect(page.getByText('Pendiente', { exact: true })).toBeVisible();
    await expect(page.getByText('Revocado', { exact: true })).toBeVisible();

    // Revocar invitación pendiente
    await page.getByRole('button', { name: 'Revocar', exact: true }).click();
    await expect(page.getByText('Pendiente', { exact: true })).toHaveCount(0);

    // Cerrar modal de Mateo y abrir el de Sofía Martínez (ya tiene familia@ejemplo.com vinculada)
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Acceso familias · Mateo López' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Acceso familias de Sofía Martínez' }).click();
    await expect(page.getByText('Cuentas vinculadas al alumno (1)')).toBeVisible();
    await expect(page.getByText('familia@ejemplo.com').first()).toBeVisible();

    await page.getByRole('button', { name: 'Revocar acceso' }).click();
    const confirmDialog = page.getByRole('alertdialog', { name: 'Confirmar revocación de cuenta' });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Confirmar revocación' }).click();

    await expect(page.getByText('Cuentas vinculadas al alumno (0)')).toBeVisible();
    await expect(page.getByText('Canjeado · acceso revocado')).toBeVisible();
  });
});
