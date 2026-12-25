# KrokoZoo PWA v1001 — pierwsza wersja hybrydowa

PWA to właściwa gra, a osobny APK „KrokoZoo – krokomierz” zbiera kroki za pomocą systemowego czujnika Androida. Komunikują się przez to samo konto Firebase.
W tej wersji: logowanie/rejestracja e-mail + hasło, nick, fotorealistyczna grafika zaakceptowanego szczeniaka, dzisiaj/łącznie, informacja o synchronizacji, instalacja PWA i widok testowy. Hodowla, karmienie i rankingi nie są jeszcze aktywne.

## 1. Osobny projekt Firebase (jednorazowo)

1. Otwórz https://console.firebase.google.com i utwórz nowy projekt (np. KrokoZoo), bez zmiany projektów innych gier.
2. W projekcie dodaj aplikację Web (ikona </>); w konfiguracji odszukaj pole **apiKey**.
3. Authentication → Sign-in method → Email/Password → włącz.
4. Realtime Database → Create database → wybierz region europejski, np. europe-west1. Wybierz **locked mode** (tryb zablokowany).
5. W zakładce Rules w tej NOWEJ bazie wklej treść pliku `database.rules.json` i wybierz Publish. NIE publikuj tych reguł w bazie używanej przez pozostałe gry.
6. Skopiuj pełny adres HTTPS bazy Realtime Database (databaseURL). Dla nowego projektu może mieć postać https://nazwa-default-rtdb.europe-west1.firebasedatabase.app.
7. apiKey oraz databaseURL są publicznymi danymi konfiguracyjnymi aplikacji Firebase. NIE używaj klucza prywatnego konta usługi ani sekretu bazy. Reguły zabezpieczają dane; dostęp do własnej gałęzi ma jedynie zalogowany użytkownik.
8. Opcjonalnie wpisz oba pola w pliku `firebase-config.js` przed wysłaniem do GitHub Pages. Jeżeli tego nie zrobisz, można podać je na każdym urządzeniu w Ustawieniach PWA oraz w Ustawieniach APK.

## 2. Publikacja PWA na GitHub Pages

Rozpakuj ZIP. Do głównego katalogu repozytorium nowego projektu wstaw index.html, style.css, app.js, firebase-config.js, manifest.webmanifest, sw.js oraz folder assets. README.md, database.rules.json i testy są dokumentacją; nie są konieczne do publikacji.
W Settings → Pages wybierz publikację z gałęzi main, katalog / (root). Otwórz uzyskany adres HTTPS. Nie otwieraj PWA tylko jako pliku file:// — instalacja i service worker wymagają HTTPS albo localhost.
Na telefonie wybierz „Zainstaluj” (jeżeli przeglądarka udostępnia przycisk) lub „Dodaj do ekranu głównego” z menu przeglądarki.

## 3. Uruchomienie

A. W PWA otwórz Ustawienia, wpisz apiKey oraz databaseURL (jeśli nie wpisano ich w firebase-config.js).
B. Wybierz „Utwórz profil”, podaj nick, e-mail i hasło (minimum 6 znaków). Nie używaj hasła z innych kont.
C. Zainstaluj APK KrokoZoo_Licznik_v1001.apk na Androidzie 8.0+.
D. W Ustawieniach APK wpisz tę samą konfigurację, następnie zaloguj się na to samo konto e-mail/hasło. Konto tworzy się w PWA.
E. Włącz licznik. Zezwól na fizyczną aktywność i opcjonalnie powiadomienia. Poczekaj na pierwszy odczyt, następnie przejdź 30–50 kroków z telefonem. Odczekaj chwilę.
F. APK wysyła wartości dzienne w trakcie pracy licznika (próba synchronizacji co około 15 s) i po zatrzymaniu. PWA pobiera dane co około 15 s, gdy jest widoczne; można też kliknąć „Odśwież kroki”.
G. Wygaś ekran i przejdź krótki odcinek. Sprawdź przyrost po ponownym otwarciu PWA.
H. Wyłącz internet i przejdź jeszcze kilka kroków. Włącz internet i synchronizuj. Kroki zapisane lokalnie powinny zostać przesłane bez podwójnego doliczenia.

## 4. Ważne ograniczenia prototypu

- PWA nie odczytuje sprzętowego krokomierza; robi to APK. Android musi udostępniać TYPE_STEP_COUNTER lub TYPE_STEP_DETECTOR. Bez czujnika aplikacja wyświetli informację.
- Android może zatrzymywać usługę w tle; po restarcie i wymuszeniu zatrzymania uruchom licznik ręcznie. Sensor może raportować z opóźnieniem. Nie importujemy wcześniejszych kroków ani danych smartwatcha.
- PWA w trybie testowym pokazuje kreski, nie wymyśla żadnych kroków. Test lokalny APK nie jest synchronizowany z kontem online. Wcześniejszy APK v1000 nie jest nadpisywany przez nowy moduł.
- Każde urządzenie zapisuje całkowitą liczbę kroków danego dnia. PWA używa największej wartości dla każdego dnia (a nie sumy wielu telefonów), aby nie dublować spaceru. Zalecany jeden telefon jako krokomierz. Dzienny podział używa lokalnej strefy czasowej telefonu; opóźnione zdarzenia w okolicy północy mogą zostać przypisane do kolejnego dnia.
- Reguły nie zapewniają pełnej ochrony przed oszustwem własnym zmodyfikowanym klientem. Przed rywalizacją publiczną konieczne są dodatkowe zabezpieczenia i weryfikacja. W tej wersji dane każdego użytkownika są prywatne. Nie ma jeszcze rankingu ani mechaniki hodowli.
- APK został skompilowany i zweryfikowany; PWA sprawdzono w Chromium na mobilnym ekranie, z symulowanym serwerem (rejestracja, odczyt, sumowanie, zapis sesji, offline shell). Rzeczywista autoryzacja/reguły w Firebase i czujnik na konkretnym telefonie wymagają testu po konfiguracji.
- Sesja PWA jest przechowywana w pamięci przeglądarki danego originu. Publikuj tylko na zaufanym adresie i nie używaj w tym samym originie niesprawdzonych skryptów.

Wersja 1001, Android 8.0+, PWA na telefon i komputer.
