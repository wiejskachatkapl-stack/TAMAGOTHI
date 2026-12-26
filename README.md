# KrokoZoo PWA v1003 — test lokalny

To jest wyłącznie PWA dla przeglądarki, bez APK, Firebase, logowania e-mailem, hasła i synchronizacji. Używa dotychczasowej fotorealistycznej grafiki. Profil i wyniki zapisują się w localStorage przeglądarki.

## Wgranie / aktualizacja GitHub Pages

Rozpakuj ZIP. Do głównego katalogu repozytorium KrokoZoo wstaw:
- index.html
- style.css
- app.js
- detector.js
- manifest.webmanifest
- sw.js
- folder assets

README.md oraz tests zawierają dokumentację i testy, nie muszą być publikowane. Jeśli podmieniasz v1001, nie są już potrzebne firebase-config.js ani database.rules.json. Możesz usunąć *te pliki ze swojego repozytorium KrokoZoo*, nie zmieniaj reguł żadnej istniejącej bazy Firebase.

Otwórz adres HTTPS GitHub Pages. Wersja powinna wyświetlić na dole v1003 · PWA. W razie starej wersji odśwież stronę po zakończeniu aktualizacji GitHub Pages, a następnie ponownie ją otwórz. PWA można dodać do ekranu głównego standardową funkcją przeglądarki. Po pierwszym pomyślnym załadowaniu i buforowaniu przez service worker gra może otwierać się offline.

## Jak testować licznik

1. Na telefonie otwórz grę przez HTTPS (nie potrzebujesz Firebase).
2. Wpisz nick. Wybierz „Włącz licznik”.
3. Jeśli przeglądarka zapyta o dostęp do ruchu, zezwól. Poczekaj na status „Licznik aktywny”.
4. Pozostaw grę widoczną, włóż telefon do kieszeni lub trzymaj naturalnie w dłoni i przejdź 30–50 policzonych samodzielnie kroków. Porównaj liczby. Możesz zaznaczyć „Utrzymuj ekran włączony podczas pomiaru” (funkcja zależy od obsługi Screen Wake Lock przez przeglądarkę).
5. Zatrzymaj pomiar i ponownie otwórz grę. Nick oraz wyniki powinny pozostać. Zmiana daty zeruje dzisiejszy wynik, nie sumę ogólną.
6. Przy ukryciu karty, wyjściu z gry lub wygaszeniu ekranu pomiar jest celowo wstrzymywany. Po powrocie naciśnij „Wznów licznik”.

## Ograniczenia

To eksperymentalny licznik **szacujący kroki na podstawie rzeczywistych danych o przyspieszeniu**, nie systemowy krokomierz telefonu. Nie jest symulacją kroków, ale wymaga kalibracji — może zliczyć za mało, za dużo albo błędnie rozpoznać regularny ruch. Pierwsze trzy rytmiczne impulsy ustalają sekwencję; pojedynczy wstrząs nie jest krokiem. Nie importuje historycznych kroków, danych smartwatcha ani aktywności w tle. Działa tylko w widocznej PWA i na telefonie, którego przeglądarka udostępnia DeviceMotionEvent. Na komputerze bez czujnika lub przy odmowie uprawnień pojawi się informacja o braku pomiaru. Jeśli przeglądarka wspiera blokadę ekranu, PWA może utrzymywać ekran włączony; nie można tego zagwarantować. Przy wyczyszczeniu danych witryny profil i wynik znikną.

Testy jednostkowe detektora, odczyt stymulowanych sygnałów w Chromium, zapis lokalny, widok mobilny i offline shell przeszły. Fizycznego telefonu nie testowano; sprawdzenie rzeczywistej dokładności należy wykonać na własnym urządzeniu. Pliki tests nie są częścią interfejsu gry i nie umożliwiają sztucznego dopisywania kroków w PWA. W tej wersji nie ma jeszcze karmienia, etapów dorastania ani rankingu.

## Testy deweloperskie

node tests/detector.cjs
W tym katalogu uruchom python -m http.server 8765, następnie z zainstalowanymi Playwright i Chromium: node tests/pwa.cjs. Opcjonalne zmienne: BROWSER_PATH, TEST_URL. Zrzuty z testów zawierają wyłącznie przykładowe dane.
