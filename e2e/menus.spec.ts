import { test, expect, getMonthWorkdays } from './fixtures';

test.describe('Gestión de menús, especiales, alérgenos e impresión', () => {
  test.beforeEach(async ({ authenticateAs }) => {
    await authenticateAs('admin');
  });

  test('asigna menú normal, edita platos y colegios, configura menús especiales e imprime vistas mensuales', async ({ page }) => {
    const now = new Date();
    const workdays = getMonthWorkdays(now.getFullYear(), now.getMonth());
    const targetIso = workdays[0];
    const targetDayNumber = Number(targetIso.split('-')[2]);

    await page.goto('/select-school');
    await page.getByRole('button', { name: 'Gestionar Menús' }).click();
    await expect(page).toHaveURL(/\/menus$/);
    await expect(page.getByRole('main').getByRole('heading', { name: 'Gestión de Menús' })).toBeVisible();

    // Seleccionar el primer día laborable del mes actual
    const dayButton = page
      .locator('.grid.grid-cols-7.gap-2 button')
      .filter({ has: page.locator('span.text-sm', { hasText: new RegExp(`^${targetDayNumber}$`) }) });
    await dayButton.click();

    await expect(page.getByText('No hay menús registrados para este día')).toBeVisible();

    // Asignar menú principal solo a CEIP Sol (cobertura parcial)
    await page.getByRole('button', { name: 'Asignar Menú Principal' }).click();
    await expect(page.getByRole('heading', { name: 'Asignar Menú Diario' })).toBeVisible();
    await page.getByLabel('Primer Plato').fill('Lentejas estofadas');
    await page.getByLabel('Segundo Plato').fill('Pollo asado');
    await page.getByLabel('Guarnición').fill('Patatas al horno');
    await page.getByLabel('Ensalada').fill('Lechuga y tomate');
    await page.getByLabel('Postre').fill('Manzana');
    await page.getByRole('button', { name: 'CEIP Sol' }).click();
    await page.getByRole('button', { name: 'Guardar Menú Normal' }).click();

    await expect(page.getByText('Lentejas estofadas')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Asignar Menú a Colegios Restantes (1)' })).toBeVisible();

    // Editar menú normal y añadir CEIP Luna
    await page.locator('main .bg-white .bg-gray-50 button').first().click();
    await expect(page.getByRole('heading', { name: 'Editar Menú Principal' })).toBeVisible();
    await page.getByLabel('Primer Plato').fill('Crema de calabacín');
    await page.getByRole('button', { name: 'CEIP Luna' }).click();
    await page.getByRole('button', { name: 'Guardar Menú Normal' }).click();

    await expect(page.getByText('Crema de calabacín')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Asignar Menú a Colegios Restantes' })).toHaveCount(0);

    // Configurar Menús Especiales en /menus/:menuId
    await page.getByRole('button', { name: 'Configurar Menús Especiales' }).click();
    await expect(page).toHaveURL(/\/menus\/menu-/);
    await expect(page.getByRole('heading', { name: 'Menús Especiales' })).toBeVisible();
    await expect(page.getByText('Gluten', { exact: true })).toBeVisible();
    await expect(page.getByText('Lactosa', { exact: true })).toBeVisible();

    // Modificar primer plato de la primera agrupación (Gluten) y guardar
    const firstCourseRow = page.locator('tbody tr', { hasText: 'Primer Plato' });
    await firstCourseRow.locator('input').first().fill('Crema especial sin gluten');
    await page.getByRole('button', { name: 'Guardar Menús Especiales' }).click();

    await expect(page).toHaveURL(/\/menus$/);
    await dayButton.click();
    await expect(page.getByText('Menús especiales (2)')).toBeVisible();
    await page.getByRole('button', { name: /Gluten/ }).click();
    await expect(page.getByText('Crema especial sin gluten')).toBeVisible();

    // Vista previa de impresión normal
    await page.getByRole('button', { name: 'Imprimir Normal' }).click();
    const normalPrintDialog = page.getByRole('dialog', { name: 'Vista previa de menú normal' });
    await expect(normalPrintDialog).toBeVisible();
    await expect(normalPrintDialog.getByText('Crema de calabacín').first()).toBeVisible();
    await normalPrintDialog.getByRole('button', { name: 'Imprimir / Guardar PDF' }).click();
    await normalPrintDialog.getByRole('button', { name: 'Cerrar vista previa' }).click();

    // Cambiar a pestaña Menús Especiales e imprimir especiales
    await page.getByRole('button', { name: 'Menús Especiales', exact: true }).click();
    await page.getByRole('button', { name: 'Imprimir Especiales' }).click();
    const specialPrintDialog = page.getByRole('dialog', { name: 'Vista previa de menús especiales' });
    await expect(specialPrintDialog).toBeVisible();
    await expect(specialPrintDialog.getByText('Crema especial sin gluten').first()).toBeVisible();
    await specialPrintDialog.getByRole('button', { name: 'Cerrar vista previa' }).click();
  });

  test('gestiona alérgenos y asigna alérgenos a niños desde la pestaña Menús Especiales', async ({ page }) => {
    await page.goto('/menus');
    await page.getByRole('button', { name: 'Menús Especiales', exact: true }).click();

    // Sub-pestaña Alérgenos
    await expect(page.getByText('3 alérgenos')).toBeVisible();
    await page.getByRole('button', { name: 'Añadir alérgeno' }).click();
    await page.getByLabel('Nombre').fill('Frutos secos');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Frutos secos')).toBeVisible();
    await expect(page.getByText('4 alérgenos')).toBeVisible();

    const allergenRow = page.locator('tbody tr', { hasText: 'Frutos secos' });
    await allergenRow.locator('button').first().click();
    await page.getByLabel('Nombre').fill('Frutos secos y trazas');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Frutos secos y trazas')).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());
    const updatedAllergenRow = page.locator('tbody tr', { hasText: 'Frutos secos y trazas' });
    await updatedAllergenRow.locator('button').nth(1).click();
    await expect(page.getByText('Frutos secos y trazas')).toHaveCount(0);
    await expect(page.getByText('3 alérgenos')).toBeVisible();

    // Sub-pestaña Niños
    await page.getByRole('button', { name: 'Niños', exact: true }).click();
    await expect(page.getByText('3 niños con menú especial')).toBeVisible();

    await page.getByPlaceholder('Buscar por nombre, clase o colegio...').fill('Lucas');
    const lucasRow = page.locator('tbody tr', { hasText: 'Lucas' }).first();
    await expect(lucasRow.getByText('Sin alérgenos')).toBeVisible();
    await lucasRow.getByRole('button', { name: 'Editar' }).click();

    await expect(page.getByRole('heading', { name: 'Editar alérgenos de Lucas Fernández' })).toBeVisible();
    await page.locator('label', { hasText: 'Huevo' }).click();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByText('4 niños con menú especial')).toBeVisible();
  });
});
