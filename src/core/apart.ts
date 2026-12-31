/**
 * The studio's account script notes in the browser which save the account holds, and sends whatever that
 * grows into. Without the note it asks before the save here replaces the one in the account. Call this when a
 * save is replaced by another: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account
 */
export function apart(box: Pick<Storage, 'getItem' | 'setItem'>) {
  try {
    const { saves, ...notes } = JSON.parse(box.getItem('stay-put-account')!)
    if (saves) box.setItem('stay-put-account', JSON.stringify(notes))
  } catch { /* Nobody has signed in here. */ }
}
