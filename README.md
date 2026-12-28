# KrokoZoo v1036 – PWA, test iPhone

Osobne wydanie przeglądarkowe oparte na oryginalnym projekcie v1036. Nie podmieniaj nim APK.
Zachowuje trzy rasy, 8 etapów, opiekę, sklep, odznaki, lokalne rankingi KZ2 i reklamy własne.

## Publikacja
1. Rozpakuj ZIP. Wgraj wszystkie pliki i katalog assets z jego głównego poziomu do oddzielnego repozytorium lub folderu GitHub Pages (index.html ma być w katalogu, który publikujesz).
2. W ustawieniach repozytorium wybierz Pages → Deploy from a branch → właściwa gałąź i katalog, np. main / (root). Zaczekaj na publikację.
3. Otwórz adres HTTPS wyświetlony w Settings → Pages i prześlij go testerce. Nie wysyłaj samego pliku HTML i nie uruchamiaj go z aplikacji Pliki.
4. Najlepiej użyć osobnego adresu testowego; dane zapisują się w localStorage danej witryny. Nie ma połączenia z APK, Firebase ani aplikacją Zdrowie.

## iPhone
1. Otwórz link w Safari, użyj Udostępnij → Do ekranu początkowego → Dodaj (jeśli jest opcja „Otwórz jako aplikację internetową”, włącz ją). Uruchom z nowej ikony.
2. Wpisz nick, wybierz pupila i godziny snu (minimum 8 godzin).
3. Naciśnij „Włącz licznik” i potwierdź zgodę na ruch i orientację. Pomiar może wymagać kilku sekund i pierwszych kilku regularnych kroków.
4. Przejdź spokojnie 100 kroków z telefonem w ręku, nie wygaszając ekranu. Zapisz wynik i zgłoś model iPhone'a i wersję iOS. W razie problemu sprawdź komunikat w Ustawieniach gry.
5. Po 300 zarejestrowanych krokach od wyboru pupila gra rozpocznie hodowlę.
6. Sprawdź zapis po zamknięciu i ponownym otwarciu, zliczanie po kolejnym naciśnięciu „Włącz licznik”, oraz zachowanie po chwilowym ukryciu. Jeśli Safari nie udostępni strumienia czujnika po powrocie, naciśnij „Spróbuj ponownie”.

## Ograniczenia
PWA korzysta z szacunkowego detektora przyspieszeń telefonu, a nie z systemowego licznika w aplikacji Zdrowie.
Nie zlicza kroków podczas wygaszenia ekranu, w tle lub po zamknięciu, nie uzupełnia ich z historii.
Automatyczne wznowienie działa w ramach tej samej sesji strony, pod warunkiem że czujnik nadal zwraca próbki. Po całkowitym przeładowaniu strony naciśnij przycisk.
Powiadomienia i konto Apple nie są wymagane. Tryb offline działa po pomyślnym pobraniu zasobów przez service worker; dane i zdjęcia pozostają lokalne.
Usunięcie danych Safari lub aplikacji internetowej może usunąć zapis gry. Wyniki rankingu są lokalne i nie stanowią zabezpieczonych wyników serwerowych.
