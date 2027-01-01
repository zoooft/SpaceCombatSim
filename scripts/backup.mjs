import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Exercise actual file chooser and download events. No campaign mutations
// bypass the same validation, confirmation and persistence used in the UI.
export async function verifyBackup({ page, press, frame, button, wait, snap }, expected) {
  await press('missions')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'mission')
  await page.keyboard.press('l')
  await wait('logbook')
  await frame('logbook')
  assert.equal(await page.locator('.honor-note.recorded').count(), 4)

  const pending = page.waitForEvent('download')
  await press('export')
  const file = await pending
  assert.equal(file.suggestedFilename(), 'Riftwing-campaign.json')
  const backup = await readFile(await file.path())
  const envelope = JSON.parse(backup.toString('utf8'))
  assert.deepEqual(envelope.progress, expected)
  assert.equal(envelope.settings, undefined)

  const choose = async (buffer) => {
    const selected = page.waitForEvent('filechooser')
    await press('import')
    await (await selected).setFiles({ name: 'campaign.json', mimeType: 'application/json', buffer })
  }
  await choose(Buffer.from('{ "format" : "riftwing-campaign"'))
  await page.getByText('Invalid save file.', { exact: false }).waitFor()
  assert.deepEqual((await snap()).save, expected)

  const fresh = {
    unlocked: 1,
    selected: 1,
    earned: 1,
    cleared: false,
    talents: [],
    ribbons: [],
    results: {},
    ship: 'strike',
  }
  const replacement = Buffer.from(JSON.stringify({ ...envelope, progress: fresh }))
  for (const cancel of [true, false]) {
    await choose(replacement)
    await wait('restore')
    if (cancel) await frame('restore')
    assert.deepEqual((await snap()).save, expected)
    await press(cancel ? 'back' : 'restore')
    await wait('logbook')
    assert.deepEqual((await snap()).save, cancel ? expected : fresh)
  }
  await choose(backup)
  await wait('restore')
  await press('restore')
  await wait('logbook')
  assert.deepEqual((await snap()).save, expected)
  await press('back')
  await press('dev')
  await press('logbook')
  assert.equal(await button('export').count(), 0)
  assert.equal(await button('import').count(), 0)
  await press('back')
  await press('dev')
  await press('back')
  await wait('home')
  await page.reload()
  await wait('home')
  assert.deepEqual((await snap()).save, expected)
}
// Some private or file-origin profiles cannot write localStorage. Check that
// the same campaign is transferable and the pilot never gets a false save cue.
export async function verifySessionSave({ page, press, wait, snap, frame, button }) {
  await wait('missions')
  const { save, persistent } = await snap()
  assert.ok(persistent && save.cleared)
  await press('logbook')
  const pending = page.waitForEvent('download')
  await press('export')
  const backup = await readFile(await (await pending).path())
  assert.deepEqual(JSON.parse(backup.toString('utf8')).progress, save)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage unavailable for this origin', 'SecurityError')
      },
    })
  })
  await page.reload()
  await wait('home')
  assert.equal((await snap()).persistent, false)
  await press('missions')
  assert.ok(await button('mission', 4).isDisabled())
  await press('logbook')
  const chosen = page.waitForEvent('filechooser')
  await press('import')
  await (await chosen).setFiles({ name: 'campaign.json', mimeType: 'application/json', buffer: backup })
  await wait('restore')
  await press('restore')
  await wait('logbook')
  await page.getByText('Restored for this session only').waitFor()
  await frame('session-transfer')
  const restored = await snap()
  assert.equal(restored.persistent, false)
  assert.deepEqual(restored.save, save)
  const saveCopy = page.waitForEvent('download')
  await press('export')
  assert.deepEqual(await readFile(await (await saveCopy).path()), backup)
  await press('back')
  await wait('missions')
  assert.ok(await button('mission', 4).isEnabled())
  await page.reload()
  await wait('home')
  assert.equal((await snap()).save.unlocked, 1)
}
