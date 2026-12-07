import { test, expect } from './fixtures';
import { writeXlsxBytes } from '../src/lib/xlsx-codec';

test.describe('Gestión de niños e importación Excel', () => {
  test.beforeEach(async ({ authenticateAs, page }) => {
    await authenticateAs('admin');
    await page.goto('/school/school-1/children');
    await expect(page.getByRole('heading', { name: 'Listado de Niños' })).toBeVisible();
  });

  test('filtra activos, busca por nombre o clase, inscribe, edita y elimina un alumno', async ({ page }) => {
    await expect(page.getByText('Sofía Martínez')).toBeVisible();
    await expect(page.getByText('Mateo López')).toBeVisible();
    await expect(page.getByText('Lucas Fernández')).toBeVisible();
    await expect(page.getByText('Elena Inactiva')).toHaveCount(0);

    // Búsqueda por nombre y por clase
    const searchInput = page.getByPlaceholder('Buscar por nombre o clase...');
    await searchInput.fill('Lucas');
    await expect(page.getByText('Lucas Fernández')).toBeVisible();
    await expect(page.getByText('Sofía Martínez')).toHaveCount(0);

    await searchInput.fill('Infantil 3 años');
    await expect(page.getByText('Sofía Martínez')).toBeVisible();
    await expect(page.getByText('Lucas Fernández')).toHaveCount(0);
    await searchInput.fill('');

    // Inscribir nuevo alumno con alérgeno y días habituales
    await page.getByRole('button', { name: 'Inscribir Niño' }).click();
    await expect(page.getByRole('heading', { name: 'Inscribir Nuevo Alumno' })).toBeVisible();
    await page.getByLabel('Nombre').fill('Daniel');
    await page.getByLabel('Apellidos').fill('Moreno');
    await page.getByLabel('Clase').selectOption('class-2');
    await page.locator('form label', { hasText: 'Gluten' }).click();
    await page.locator('form label', { hasText: 'Lunes' }).click();
    await page.locator('form label', { hasText: 'Miércoles' }).click();
    await page.locator('form label', { hasText: 'Viernes' }).click();
    await page.getByRole('button', { name: 'Inscribir Alumno' }).click();

    await expect(page.getByRole('heading', { name: 'Inscribir Nuevo Alumno' })).toHaveCount(0);
    const danielRow = page.locator('tbody tr', { hasText: 'Daniel Moreno' });
    await expect(danielRow).toBeVisible();
    await expect(danielRow.getByText('Primaria 1º')).toBeVisible();
    await expect(danielRow.getByText('Sí (1)')).toBeVisible();
    await expect(danielRow.getByText('L, X, V')).toBeVisible();

    // Editar alumno
    await danielRow.getByTitle('Editar').click();
    await expect(page.getByRole('heading', { name: 'Editar Alumno' })).toBeVisible();
    await page.getByLabel('Nombre').fill('Daniela');
    await page.getByLabel('Clase').selectOption('class-1');
    await page.getByRole('button', { name: 'Guardar Cambios' }).click();

    const danielaRow = page.locator('tbody tr', { hasText: 'Daniela Moreno' });
    await expect(danielaRow).toBeVisible();
    await expect(danielaRow.getByText('Infantil 3 años')).toBeVisible();

    // Eliminar alumno
    await danielaRow.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByRole('heading', { name: 'Confirmar Eliminación' })).toBeVisible();
    await page.getByRole('button', { name: 'Eliminar Alumno' }).click();

    await expect(page.getByText('Daniela Moreno')).toHaveCount(0);
  });

  test('descarga plantilla, valida extensión, previsualiza errores/duplicados e importa alumnos desde Excel', async ({ page }) => {
    await page.getByRole('button', { name: 'Importar Excel' }).click();
    await expect(page.getByRole('heading', { name: 'Importar alumnos desde Excel' })).toBeVisible();

    // Descargar plantilla .xlsx
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar plantilla .xlsx' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);

    // Subir fichero con extensión inválida
    const fileInput = page.getByLabel('Fichero .xlsx para importar');
    await fileInput.setInputFiles({
      name: 'alumnos.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('nombre,apellidos,aula\nAna,Lopez,Infantil 3 años'),
    });
    await expect(
      page.getByText('El fichero debe ser un Excel .xlsx: descarga la plantilla y vuelve a intentarlo.'),
    ).toBeVisible();

    // Subir .xlsx real con 2 válidas, 1 duplicada y 1 con error de aula
    const xlsxBytes = writeXlsxBytes([
      ['nombre', 'apellidos', 'aula'],
      ['Valeria', 'Ruiz', 'Infantil 3 años'],
      ['Pablo', 'Sanz', 'Primaria 1º'],
      ['Mateo', 'López', 'Infantil 3 años'],
      ['Nora', 'Gómez', 'Aula Fantasma'],
    ]);

    await fileInput.setInputFiles({
      name: 'alumnos-import.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(xlsxBytes),
    });

    // Paso 2: Previsualizar
    await expect(page.getByText('Previsualización de')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar importación (2)' })).toBeVisible();
    await expect(page.locator('tbody tr', { hasText: 'Valeria' }).getByText('Lista', { exact: true })).toBeVisible();
    await expect(page.locator('tbody tr', { hasText: 'Mateo' }).getByText('Duplicada')).toBeVisible();
    await expect(page.locator('tbody tr', { hasText: 'Nora' }).getByText('Con error')).toBeVisible();

    // Confirmar importación
    await page.getByRole('button', { name: 'Confirmar importación (2)' }).click();

    await expect(
      page.getByText('Importación completada: 2 alumnos añadidos, 1 omitidos (duplicados), 1 con error.'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Importar alumnos desde Excel' })).toHaveCount(0);
    await expect(page.getByText('Valeria Ruiz')).toBeVisible();
    await expect(page.getByText('Pablo Sanz')).toBeVisible();
  });
});
