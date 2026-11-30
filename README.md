# Peek Hole, sito thisispeekhole.com

Sito statico (HTML, CSS e JavaScript senza librerie) con un piccolo server Node per il modulo di candidatura.

## Cosa c'è

| Percorso | Cosa contiene |
|---|---|
| `index.html` | Home: intro "Sbircia pure", cosa facciamo, come si entra, mappamondo, FAQ, contatti, blog |
| `blog/` | Indice del blog e 3 articoli su Peekhole in GTA 6 |
| `privacy.html`, `404.html` | Informativa e pagina di errore |
| `assets/` | CSS, JS, font (Poppins e Montserrat, inclusi nel sito), logo e immagini |
| `server/` | Server del modulo contatti, servizio systemd, configurazione Nginx, script di installazione |

## Pubblicare sul VPS

Sul VPS, da root:

```bash
cd /root
git clone https://github.com/SamuraiV2077/peekhole_sito.git
cd peekhole_sito
bash server/install.sh
```

Lo script:
- copia il sito in `/var/www/thisispeekhole.com`;
- installa Node.js se manca;
- chiede il webhook Discord e lo salva in `/etc/peekhole/contact.env`, fuori dal repository;
- avvia il servizio `peekhole-contact`;
- aggiunge `/api/contact` alla sola configurazione Nginx di thisispeekhole.com, con un backup e il controllo `nginx -t`.

Gli altri siti del server non vengono toccati.

Per aggiornare il sito dopo una modifica: `cd /root/peekhole_sito && git pull && bash server/install.sh` (il webhook già salvato non viene chiesto di nuovo).

Se l'https non è ancora attivo, dopo il primo install:

```bash
certbot --nginx -d thisispeekhole.com -d www.thisispeekhole.com --redirect
bash server/install.sh
```

## Il webhook

Il webhook Discord non va mai nel codice né su GitHub. Sta solo in `/etc/peekhole/contact.env`. Per cambiarlo, modifica quel file e lancia `systemctl restart peekhole-contact`.

## Modificare i contenuti

Testi, FAQ, contatti e articoli sono direttamente nei file HTML. Il numero WhatsApp e l'account Instagram compaiono in più pagine: se cambiano, cercali in tutti i file.

## Note

- Il sito non usa cookie né strumenti di tracciamento.
- Se il server del modulo non risponde, il modulo propone di mandare gli stessi dati su WhatsApp.
- Peek Hole non è collegato a Rockstar Games o a GTA: la nota è nel footer e negli articoli.
