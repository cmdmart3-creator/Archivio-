"""Simula riapertura IndexedDB ed eventi ritardati dal selettore file di sistema."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from regression import URL, click, serve
from vault import open_vault, unlock


def check_transactions(p):
    p.goto(URL)
    # Esegui lo stesso modulo in uno scope isolato per chiudere la connessione a comando.
    source = (Path(__file__).resolve().parents[1] /
              'src/core/storage.js').read_text(encoding='utf-8')
    result = p.evaluate("""async () => {
        const LS={set(){}}, uid=()=>1, backupChanged=()=>{};
    """ + source + """
        db=hookDB(await openDB());
        db.close();
        await put('blobs','iniziale','prova');
        let calls=0;
        try{
          await tx('blobs','readwrite',s=>{
            s.put('modificato','prova');
            calls++;
            throw new DOMException('Interruzione','InvalidStateError')
          })
        }catch(e){if(e.name!=='InvalidStateError')throw e}
        const value=await get('blobs','prova');
        db.close();
        return [calls,value]
    }""")
    assert result == [1, 'iniziale'], result


def check_vault_recovery(p):
    open_vault(p)
    p.click('#vaultClose')
    p.evaluate("""()=>{
        const original=IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction=function(...args){
            if(this.name==='archivio-cassaforte'){
                IDBDatabase.prototype.transaction=original;
                throw new DOMException('Memoria non disponibile','InvalidStateError')
            }
            return original.apply(this,args)
        }
    }""")
    click(p, '#openVault')
    p.wait_for_selector('#vaultStatus:has-text("Operazione interrotta")')
    p.click('#vaultClose')
    click(p, '#openVault')
    p.wait_for_selector('#vaultPass')
    p.evaluate("window.oldPicker=document.getElementById('vaultRestore')")
    unlock(p, 'frase sintetica prova', True)
    p.wait_for_selector('#vaultNote')
    p.evaluate("""()=>{
        const files=new DataTransfer();
        files.items.add(new File(['test'],'copia.avlt'));
        window.oldPicker.files=files.files;
        window.oldPicker.dispatchEvent(new Event('change'));
    }""")
    assert p.locator('#vaultNote').is_visible()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for check in [check_transactions, check_vault_recovery]:
            page = browser.new_page(locale='it-IT')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', serve)
            check(page)
            assert not errors, errors
            page.close()
            print(check.__name__, 'OK')
        browser.close()
