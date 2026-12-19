# Рефакториг FileSystem сервис

В Main процессе есть модуль представляющий работу с файловой системой. (src\main\services\FileSystem.ts) Сейчас у него три функции:

1. Работа с текстовыми файлами.
2. Работа с шифрованными файлами.
3. Работа с системным каталогом AppData.

## Планируемая архитекутра сервисов

В приложении планируется разделение на два вида сервисов.

1. src/main/services/system - сервисы, которые напрямую зависят от electron, node.js и API OS.
2. src/main/services/workflow - сервисы представляющие алгоритмы, например сервис ExportData, который сам вызывает system сервисы.

Зависимости между сервисами одного слоя (system → system) допустимы.

## Планируемые изменения

Весь сервис src\main\services\FileSystem.ts представляет из себя system. Но его нужно разделить на три разных сервиса.

1. src/main/services/system/TextFileService.ts - только работа с текстовыми файлами.
2. src/main/services/system/EncryptedFileService.ts - только работа с шифрованными файлами.
3. src/main/services/system/AppDataService.ts - функции для сохранения данных в AppData, строит правильные пути, использует TextFileService и EncryptedFileService.
4. src/main/services/system/helpers.ts - функция buildExportPath (построение пути экспорта в системную папку Documents), переносится из FileSystem.ts.

### Характеристики модулей

- Каждый сервис должен представлять из себя JavaScript модуль на TypeScript.
- Каждый модуль должен экспортировать функции. Экспорт класса не нужен.
- Каждый модуль покрыт unit тестом. Unit Test выполняет mock зависимостей и тестирует код модуля.

### Unit Tests

Файл теста расположен рядом с файлом кода. Суффикс файла .spec.ts. Пример:

 - модуль TextFileService.ts
 - тест TextFileService.spec.ts

 ## Замечания по реализации

 В рамках этой задачи нужно выполнить рефакторинг существующего модуля FileSystem.ts. Сам FileSystem.ts и его тесты в результате должен быть удалён. Алгоритмы из FileSystem.ts следует перенести в соответствующие функции TextFileService.ts, EncryptedFileService.ts, AppDataService.ts. Тесты должны быть перенесены в соотстветсующие тестовые файлы и при необходимости дополнены. Существующие в коде вызовы к старому модулю FileSystem.ts должны быть заменены соответствующими вызовами к новым модулям.

## Реализация

Последовательность работ. Каждый unit — законченный шаг, завершающийся зелёными `npm run typecheck && npm test`; старый FileSystem.ts удаляется только на последнем шаге, поэтому после каждого этапа приложение остаётся рабочим.

### U1. TextFileService

- Создать `src/main/services/system/TextFileService.ts`: экспортируемые функции `getTextFile(filename)`, `putTextFile(filename, content)` — логика переносится из FileSystem без изменений (node:fs/promises, utf8).
- Создать `TextFileService.spec.ts`: перенести сценарий «save and load text files» из FileSystem.spec.ts; в соответствии с требованиями к модулям мокать зависимости node:fs/promises.

### U2. EncryptedFileService

- Создать `src/main/services/system/EncryptedFileService.ts`: экспортируемые функции `getEncryptedFile(filename, hexKey)`, `putEncryptedFile(filename, hexKey, content)`; вспомогательные функции `readBytes`, `readAllText` перенести внутрь модуля (не экспортировать). Алгоритм и константы (`@main/CONST`: FS_ALGORITHM, FS_ENCRYPTION_KEY_SIZE, FS_ENCRYPTION_IV_SIZE) не менять.
- Создать `EncryptedFileService.spec.ts`: перенести сценарий «save and load encrypted content» из FileSystem.spec.ts.

### U3. helpers.ts (путь экспорта)

- Создать `src/main/services/system/helpers.ts`: экспортируемая функция `buildExportPath(filename)` — `path.join(app.getPath('documents'), path.basename(filename))`, переносится из FileSystem (решение по Q1).
- Создать `helpers.spec.ts`: покрытие построения пути, включая нормализацию basename (случаи `../`, вложенные пути); мок electron `app.getPath`.

### U4. AppDataService

- Создать `src/main/services/system/AppDataService.ts`: пять экспортируемых функций с сигнатурами, идентичными старым методам FileSystem, — целевой вид модуля приведён в ответе на Q3: `getAppDataTextFile`, `putAppDataTextFile`, `getAppDataEncryptedFile`, `putAppDataEncryptedFile`, `buildAppDataPath`. Внутри использует TextFileService и EncryptedFileService (зависимости system → system допустимы, Q4).
- Создать `AppDataService.spec.ts`: перенести сценарии AppData («save and load content from file» — обычный и шифрованный) и параметризованный тест `buildAppDataPath`; TextFileService/EncryptedFileService мокать.

### U5. Перевести вызовы AppData на новые сервисы

- `src/main/services/DataStorage.ts`: вызовы `FileSystem.putAppDataEncryptedFile` / `getAppDataEncryptedFile` заменить на AppDataService.
- `src/main/handlers3/DataHandler.ts`: аналогичная замена (три вызова).
- `src/main/services/backward-converters/rename-marks.ts`: `FileSystem.buildAppDataPath` → `AppDataService.buildAppDataPath`.

### U6. Перевести команды Import/Export на новые модули

- `src/main/models/commands/Export.ts`, `Import.ts`: путь через `helpers.buildExportPath`, операции с файлом через `TextFileService`; поведение команд не менять (Q2 — в workflow-сервисы не превращаем).
- `src/main/models/commands/Export.spec.ts`: заменить мок модуля FileSystem на моки новых модулей (`system/helpers`, `TextFileService`).

### U7. Удалить старый модуль и финальная проверка

- Удалить `src/main/services/FileSystem.ts` и `FileSystem.spec.ts`; сценарии перенесены в U1–U4, при обнаружении непокрытого — заранее дополнить тесты новых сервисов.
- Проверка: `npm run typecheck && npm test`; запуск приложения (`npm start`) и ручная проверка работоспособности (Q5).

## Открытые вопросы

Вопросы, которые нужно решить до начала (или в ходе) реализации.

Все вопросы решены 2026-12-19: ответы зафиксированы под каждым вопросом и учтены в тексте плана.

### Q1. Куда девать `buildExportPath`? (закрыт)

В FileSystem.ts есть функция построения пути экспорта в системную папку Documents (`app.getPath('documents')`, используется в `src/main/models/commands/Export.ts` и `src/main/models/commands/Import.ts`). Она не попадает ни в один из трёх планируемых сервисов (TextFileService, EncryptedFileService, AppDataService), а сам FileSystem.ts должен быть удалён. Варианты:

- выделить отдельный system-сервис для путей экспорта;
- перенести построение пути в будущий workflow-сервис ExportData (см. Q2);
- иной вариант.

**Ответ:** создать файл `src/main/services/system/helpers.ts` и вынести в него `buildExportPath` (сигнатура без изменений). Файл добавлен в раздел «Планируемые изменения».

### Q2. Входит ли в задачу рефакторинг команд Import/Export? (закрыт)

Раздел «Планируемая архитектура» упоминает workflow-сервисы с примером ExportData, но раздела «Планируемые изменения» покрывает только разбиение FileSystem.ts на три system-сервиса. При этом команды `Export` и `Import` (`src/main/models/commands/`) сейчас вызывают FileSystem напрямую (`buildExportPath`, `getTextFile`/`putTextFile`). Нужно решить:

- превращать ли Export/Import в workflow-сервис (ExportData) в рамках этой задачи или ограничиться переходом на вызовы новых модулей;
- как обновить `Export.spec.ts` — он мокает весь модуль FileSystem.

**Ответ:** нет, рефакторинг команд Import/Export в workflow-сервисы вне рамок этой задачи — только рефакторинг FileSystem-сервиса. Команды достаточно перевести на вызовы новых модулей: путь через `helpers.buildExportPath`, файловые операции через `TextFileService`.

### Q3. Какой API будет у AppDataService и где живёт ключ шифрования? (закрыт)

План говорит, что AppDataService «использует TextFileService и EncryptedFileService». Нужно уточнить форму:

- дублирует ли AppDataService все четыре функции (`getAppDataTextFile`, `putAppDataTextFile`, `getAppDataEncryptedFile`, `putAppDataEncryptedFile`) с прокидыванием hexKey дальше, или экспортирует только построение пути (`buildAppDataPath`), а вызывающий код сам обращается к TextFileService/EncryptedFileService;
- должно ли AppDataService знать про ключ шифрования (hexKey), или управление ключами остаётся вне его зоны ответственности (fileSystemKey.ts, `model.fsKey`);
- прямой вызов `buildAppDataPath` из `src/main/services/backward-converters/rename-marks.ts` — переводим его на AppDataService?

**Ответ:** AppDataService будет экспортировать пять функций с сигнатурами, идентичными текущим методам старого `FileSystem`, — как экспортируемые функции, а не методы класса: `getAppDataTextFile`, `putAppDataTextFile`, `getAppDataEncryptedFile`, `putAppDataEncryptedFile`, `buildAppDataPath`. hexKey прокидывается как раньше. Целевой вид модуля:

```ts
import { app } from 'electron';
import path from 'node:path';
import * as TextFileService from './TextFileService';
import * as EncryptedFileService from './EncryptedFileService';

export function getAppDataTextFile(filename: string): Promise<string> {
  return TextFileService.getTextFile(buildAppDataPath(filename));
}

export function putAppDataTextFile(filename: string, content: string) {
  return TextFileService.putTextFile(buildAppDataPath(filename), content);
}

export function getAppDataEncryptedFile(filename: string, hexKey: string): Promise<string> {
  return EncryptedFileService.getEncryptedFile(buildAppDataPath(filename), hexKey);
}

export function putAppDataEncryptedFile(filename: string, hexKey: string, content: string) {
  return EncryptedFileService.putEncryptedFile(buildAppDataPath(filename), hexKey, content);
}

export function buildAppDataPath(filename: string) {
  return path.join(app.getPath('userData'), `wcd-${path.basename(filename)}`);
}
```

Прямой вызов `buildAppDataPath` из `src/main/services/backward-converters/rename-marks.ts` переводим на экспортируемую функцию AppDataService.

### Q4. Допустимы ли зависимости system → system? (закрыт)

Архитектурный раздел описывает workflow как слой, который вызывает system-сервисы, но ничего не говорит о взаимных зависимостях между самими system-сервисами. При этом по плану AppDataService использует TextFileService и EncryptedFileService. Нужно подтвердить:

- такая зависимость намеренна;
- юнит-тест AppDataService должен мокать TextFileService и EncryptedFileService (как это сейчас делается для зависимостей в тестах).

**Ответ:** да, зависимости system → system допустимы. Юнит-тест AppDataService мокать TextFileService и EncryptedFileService. Правило зафиксировано в разделе «Планируемая архитектура сервисов».

### Q5. Что делать с остальными сервисами в `src/main/services/`? (закрыт)

Каталог уже содержит: `SecureStorage.ts`, `PinGuard.ts`, `DataStorage.ts`, `tokens.ts`, `fileSystemKey.ts`, `backward-converters/`. Нужно решить объём перестройки каталога:

- переносить ли эти файлы в подкаталоги `system/` и `workflow/` в рамках этой задачи (и как их классифицировать — например, DataStorage ближе к workflow, PinGuard/SecureStorage — к system);
- или реорганизация ограничивается только FileSystem.ts, а новые подкаталоги изначально содержат лишь три новых сервиса.

**Ответ:** остальные сервисы не рефакторить. Изменения в других файлах и сервисах допускаются только для исправления обращений к старому модулю FileSystem (импорты, вызовы, моки в тестах — например, `Export.spec.ts`). Приложение по результату должно остаться рабочим.


