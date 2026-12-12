import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const origin = new URL(process.env.WORKFLOW_TEST_ORIGIN);
assert.equal(origin.hostname, '127.0.0.1');
const admin = { email: 'admin-fase10@example.test', password: process.env.WORKFLOW_TEST_ADMIN };
const student = {
  email: 'estudiante-fase10@example.test',
  password: process.env.WORKFLOW_TEST_STUDENT,
};
assert.ok(admin.password && student.password);
const title = 'Cuestionario sintético completo';
const evidence = process.env.WORKFLOW_TEST_EVIDENCE;

test(
  'constructor, guardado entre sesiones y nuevo intento desde Chromium',
  { timeout: 90_000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_BIN || undefined,
    });
    t.after(() => browser.close());
    async function pageFor(account) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const historyWarnings = [];
      let discard = true;
      page.on('dialog', (dialog) => {
        if (
          dialog.message().includes('cambios no confirmados') ||
          dialog.type() === 'beforeunload'
        ) {
          historyWarnings.push(dialog.type());
          return discard ? dialog.accept() : dialog.dismiss();
        }
        return dialog.accept();
      });
      await page.goto(origin.href);
      await page.getByLabel('Correo electrónico').fill(account.email);
      await page.getByLabel('Contraseña', { exact: true }).fill(account.password);
      await page.getByRole('button', { name: 'Iniciar sesión' }).click();
      await page.waitForURL(account === admin ? '**/dashboard' : '**/test');
      return {
        page,
        context,
        historyWarnings,
        protect: () => {
          discard = false;
        },
        allowDiscard: () => {
          discard = true;
        },
      };
    }
    async function capture(page, filename) {
      if (evidence)
        await page.screenshot({ path: join(evidence, filename + '.png'), fullPage: true });
    }

    const manager = await pageFor(admin);
    const page = manager.page;
    await page.goto(new URL('/cuestionarios/nuevo', origin).href);
    await page.getByLabel('Nombre', { exact: true }).fill(title);
    await page
      .getByLabel('Descripción', { exact: true })
      .fill('Datos sintéticos para verificar los cinco tipos.');
    await page.getByRole('checkbox', { name: 'Calcular puntuación' }).check();
    const types = ['unica', 'multiple', 'binaria', 'likert', 'abierta'];
    for (const [i, kind] of types.entries()) {
      await page.getByRole('button', { name: 'Agregar pregunta' }).click();
      const box = page.getByRole('article', { name: 'Pregunta ' + (i + 1), exact: true });
      await box.locator('select').selectOption(kind);
      await box.getByLabel('Enunciado').fill('Pregunta sintética ' + (i + 1));
      if (kind === 'unica' || kind === 'multiple') {
        await box.getByLabel('Opción 1', { exact: true }).fill('Alternativa A');
        await box.getByLabel('Opción 2', { exact: true }).fill('Alternativa B');
      }
      if (kind === 'abierta') await box.getByRole('checkbox', { name: 'Obligatoria' }).uncheck();
    }
    await capture(page, '01-constructor-cinco-tipos');
    await page.getByRole('button', { name: 'Vista previa' }).click();
    await page.getByRole('region', { name: 'Vista previa', exact: true }).waitFor();
    await capture(page, '02-vista-previa');
    await page.getByRole('button', { name: 'Cerrar vista previa' }).click();
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await page.waitForURL('**/cuestionarios/personalizados/*');
    await page.getByRole('article', { name: 'Pregunta 5', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    await page.getByText('Versión publicada.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Activar', exact: true }).click();
    await page.getByText('Activo', { exact: true }).waitFor();

    await page.goto(new URL('/asignaciones', origin).href);
    await page.getByRole('combobox', { name: /^Cuestionario/ }).selectOption({ label: title });
    await page.getByLabel(/Asignar a/).selectOption('estudiantes');
    const target = page.getByLabel(/^Destinatario/);
    const match = target.locator('option', { hasText: 'Estudiante sintético' });
    await match.waitFor({ state: 'attached' });
    await target.selectOption(await match.getAttribute('value'));
    await page.getByRole('button', { name: 'Revisar asignación' }).click();
    const confirmation = page.getByRole('dialog');
    await confirmation.getByRole('button', { name: 'Asignar', exact: true }).click();
    await page.getByText('Asignación guardada.', { exact: true }).waitFor();

    const first = await pageFor(student);
    const card = (view) =>
      view
        .getByRole('article')
        .filter({ has: view.getByRole('heading', { name: title, exact: true }) });
    await card(first.page).getByText('Pendiente', { exact: true }).waitFor();
    await capture(first.page, '03-pendiente');
    await card(first.page).getByRole('button', { name: 'Iniciar cuestionario' }).click();
    await first.page.getByRole('radio', { name: 'Alternativa A', exact: true }).check();
    await first.page
      .getByRole('status')
      .getByText('Guardado correctamente', { exact: false })
      .waitFor();
    await capture(first.page, '04-guardado-automatico');
    const location = first.page.url();
    await first.page.getByRole('link', { name: 'Mis evaluaciones' }).click();
    await first.page.waitForURL('**/test');
    await first.page.goBack();
    await first.page.waitForURL(location);
    await first.page.getByRole('radio', { name: 'Alternativa A', exact: true }).waitFor();
    assert.equal(
      await first.page.getByRole('radio', { name: 'Alternativa A', exact: true }).isChecked(),
      true,
    );
    await first.page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await first.context.setOffline(true);
    await first.page.getByRole('checkbox', { name: 'Alternativa B', exact: true }).check();
    await first.page.getByRole('status').getByText('Sin conexión', { exact: false }).waitFor();
    await capture(first.page, '10-sin-conexion');
    first.protect();
    const checkWarning = async (action, expected) => {
      const event = first.page.waitForEvent('dialog');
      await action();
      await event;
      assert.equal(first.historyWarnings.length, expected);
      await first.page.waitForURL(location);
      assert.equal(
        await first.page.getByRole('checkbox', { name: 'Alternativa B', exact: true }).isChecked(),
        true,
      );
    };
    await checkWarning(() => first.page.evaluate(() => history.forward()), 1);
    await checkWarning(() => first.page.evaluate(() => history.back()), 2);
    await checkWarning(() => first.page.getByRole('link', { name: 'Mis evaluaciones' }).click(), 3);
    await checkWarning(() => first.page.getByRole('button', { name: 'Cerrar sesión' }).click(), 4);
    const reloadWarning = first.page.waitForEvent('dialog');
    await first.page.reload().catch(() => {});
    assert.equal((await reloadWarning).type(), 'beforeunload');
    assert.equal(first.historyWarnings.length, 5);
    first.allowDiscard();
    await first.context.setOffline(false);
    await first.page.route(
      '**/progreso',
      async (route) => {
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        await route.abort('failed');
      },
      { times: 1 },
    );
    await first.page.getByRole('button', { name: 'Guardar ahora' }).click();
    await first.page.getByRole('status').getByText('Error al guardar', { exact: false }).waitFor();
    await first.page.getByRole('button', { name: 'Guardar y salir' }).click();
    await card(first.page).getByText('En progreso', { exact: true }).waitFor();
    await capture(first.page, '05-guardar-y-salir');
    await first.page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await first.page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
    await first.page.goBack();
    await first.page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
    assert.equal(
      await first.page.getByRole('checkbox', { name: 'Alternativa B', exact: true }).count(),
      0,
    );
    await first.context.close();

    const second = await pageFor(student);
    await card(second.page).getByRole('link', { name: 'Continuar cuestionario' }).click();
    assert.equal(
      await second.page.getByRole('checkbox', { name: 'Alternativa B', exact: true }).isChecked(),
      true,
    );
    assert.equal(await second.page.getByText('Pregunta 2 de 5', { exact: true }).count(), 1);
    await capture(second.page, '06-reanudacion-otro-contexto');
    const third = await pageFor(student);
    const option = (view, letter) =>
      view.getByRole('checkbox', {
        name: 'Alternativa ' + letter,
        exact: true,
      });
    await card(third.page).getByRole('link', { name: 'Continuar cuestionario' }).click();
    await option(third.page, 'B').waitFor();
    await third.context.setOffline(true);
    await option(third.page, 'B').uncheck();
    await third.page.getByRole('button', { name: 'Guardar ahora' }).click();
    await third.page.getByRole('status').getByText('Sin conexión', { exact: false }).waitFor();
    await option(second.page, 'A').check();
    await second.page
      .getByRole('status')
      .getByText('Guardado correctamente', { exact: false })
      .waitFor();
    await third.context.setOffline(false);
    await third.page.getByRole('button', { name: 'Guardar ahora' }).click();
    await third.page
      .getByRole('status')
      .getByText('Conflicto de actualización', { exact: false })
      .waitFor();
    await third.page.getByRole('button', { name: 'Recuperar avance del servidor' }).click();
    await option(third.page, 'B').waitFor();
    assert.equal(await option(third.page, 'A').isChecked(), true);
    assert.equal(await option(third.page, 'B').isChecked(), true);
    await third.context.setOffline(true);
    await option(third.page, 'B').uncheck();
    const closed = third.page.waitForEvent('close');
    await third.page.close({ runBeforeUnload: true });
    await closed;
    assert.deepEqual(third.historyWarnings, ['beforeunload']);
    await third.context.close();
    await second.page.reload();
    await option(second.page, 'B').waitFor();
    assert.equal(await option(second.page, 'B').isChecked(), true);
    await second.page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await second.page.getByRole('radio', { name: 'Sí', exact: true }).check();
    await second.page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await second.page.getByRole('radio', { name: '1', exact: true }).check();
    await second.page.getByRole('button', { name: 'Finalizar cuestionario' }).click();
    await card(second.page).getByText('Finalizado', { exact: true }).waitFor();
    await capture(second.page, '07-finalizado');
    for (const width of [360, 390, 768, 1024, 1440, 1920]) {
      await second.page.setViewportSize({ width, height: 900 });
      assert.ok(
        await second.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `desbordamiento a ${width}px`,
      );
      await capture(second.page, 'ancho-' + width);
    }

    await page.goto(new URL('/seguimiento', origin).href);
    const row = page.getByRole('row').filter({ hasText: title });
    await row.getByText('Finalizado', { exact: true }).waitFor();
    await capture(page, '08-seguimiento');
    await row.getByRole('button', { name: 'Ver historial' }).click();
    await page.getByLabel('Motivo obligatorio').fill('Validación de un único intento adicional');
    await page.getByRole('button', { name: 'Autorizar nuevo intento' }).click();
    await page.getByText('Nuevo intento autorizado para un solo uso.', { exact: true }).waitFor();
    await capture(page, '09-nuevo-intento-autorizado');
    await second.page.reload();
    await card(second.page).getByRole('button', { name: 'Iniciar cuestionario' }).waitFor();
  },
);
