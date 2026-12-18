# PhotoBatch

Пакетная обработка фото для macOS. Приложение на Electron: весь интерфейс и логика — в `renderer/index.html` (та же версия v8, что и веб-версия), плюс нативная оболочка для выбора папки сохранения и записи файлов.

## Структура

```
photo-batch/
├── main.js                  # главный процесс Electron (окно, диалог выбора папки, запись файлов)
├── preload.js               # безопасный мост window.photoBatchNative
├── renderer/
│   └── index.html           # всё приложение PhotoBatch v8 (UI, стили, логика)
├── build/
│   └── icon.png             # иконка приложения (512×512)
├── package.json             # зависимости и конфиг electron-builder
└── .github/workflows/
    └── build-macos.yml      # сборка .dmg и .zip на GitHub Actions (macos-latest)
```

## Сборка на GitHub (без CocoaPods и Homebrew)

1. Создайте репозиторий на GitHub и загрузите в него содержимое папки `photo-batch/` (файлы должны лежать в корне репозитория: `package.json`, `main.js`, `renderer/`, `.github/`).
2. Запушьте в ветку `main` (или `master`) — workflow запустится сам. Либо откройте **Actions → Build PhotoBatch for macOS → Run workflow**.
3. Дождитесь окончания сборки и скачайте артефакт **PhotoBatch-macOS** (внутри `PhotoBatch-1.0.0.dmg` и `.zip` для x64 и arm64).

Никаких CocoaPods, Homebrew и Xcode-проектов не требуется: сборка идёт через `npm install` + `electron-builder` на готовом образе `macos-latest`.

## Локальный запуск (если есть Node.js)

```bash
npm install
npm start
```

## Что умеет

Все функции версии v8: пакетная обработка, свет/цвет, приближение от центра, обрезка, водяной знак, удаление и замена фона (прозрачный/белый/цвет, пипетка), выравнивание по краям, «Вернуть исходник», общая история «Назад/Вперёд» (⌘Z / ⇧⌘Z), выбор папки сохранения, экспорт PNG с прозрачностью.

В нативной версии выбор папки и сохранение идут через системный диалог macOS и запись на диск (а не через браузерный `showDirectoryPicker`), поэтому работает в Electron без ограничений.
