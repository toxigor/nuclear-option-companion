# Nuclear Option Companion

![Flight lead · Nuclear Option Companion](docs/media/banner.png)

[English](README.md) · **Русский**　|　[Открыть демо](https://toxigor.github.io/nuclear-option-companion/demo/) · [Руководство пилота](https://toxigor.github.io/nuclear-option-companion/guide/?lang=ru) · [Thunderstore](https://thunderstore.io/c/nuclear-option/p/ToxIgor/NuclearOptionCompanion/) · [Версии](https://github.com/toxigor/nuclear-option-companion/releases) · [Сообщить о проблеме](https://github.com/toxigor/nuclear-option-companion/issues/new/choose)

Оставь тактическую карту открытой на весь полёт. Вынеси приборы, вооружение, защиту и схему повреждений на второй монитор или планшет в домашней сети. Панель работает в браузере, а мод устанавливается только на игровой ПК.

**Ранний доступ · Windows · Nuclear Option 0.35.4**

Полностью фанатский мод от **ToxIgor** для [Nuclear Option](https://store.steampowered.com/app/2168680/). Разработчик и издатель игры — [Shockfront Studios](https://linktr.ee/shockfrontstudios). Автор мода никак не связан со студией.

> **Уведомление правообладателя · [EULA, п. 5.2](https://store.steampowered.com//eula/2168680_eula_0)**
>
> This project is an unofficial community modification and is not affiliated with, sponsored by, or endorsed by Shockfront Studios Pty Ltd. Original Nuclear Option assets, vehicle designs, audio, and code are Copyright Shockfront Studios Pty Ltd 2026. All rights reserved.
>
> Nuclear Option, the Nuclear Option logo, Shockfront Studios, the Shockfront Studios logo, and all associated logos, illustrations, images, names, vehicles, aircraft, locations, weapons, characters, and the distinctive likeness thereof, are either ® or ™, and/or © Shockfront Studios Pty Ltd, variably registered around the world. Developed and published by Shockfront Studios Pty Ltd. All other trademarks, logos, and copyrights are property of their respective owners.

## Попробуй без установки

[Открой интерактивное демо](https://toxigor.github.io/nuclear-option-companion/demo/). Все показания и карта учебные. Выбери **Salvo**, чтобы проследить за залпом ракет, **Damage cycle** для просмотра повреждений или **Shutdown** для остановки и повторного запуска двигателей.

| [Приборы](https://toxigor.github.io/nuclear-option-companion/demo/) | [Повреждения](https://toxigor.github.io/nuclear-option-companion/demo/?demo=damage) |
| :--- | :--- |
| ![Авиагоризонт, скорость и высота](docs/media/attitude.webp) | ![Последовательные повреждения самолёта](docs/media/damage.webp) |
| **Карта** · [Залп ракет](https://toxigor.github.io/nuclear-option-companion/demo/?demo=salvo) | **Двигатели** · [Остановка и запуск](https://toxigor.github.io/nuclear-option-companion/demo/?demo=shutdown) |
| ![Движение контактов на учебной карте](docs/media/salvo.webp) | ![Остановка и запуск четырёх двигателей](docs/media/start.webp) |

[Панель целиком](docs/media/normal.png) · [Повреждение вертолёта](docs/media/rotor.png) · [Карта и приборы при залпе](docs/media/salvo.png)

## Установка на игровой ПК

Нужна легальная копия Nuclear Option. Закрой игру и выбери профиль Nuclear Option в **Thunderstore Mod Manager**. Если раньше импортировал ZIP вручную, отключи старую копию перед установкой.

**Через каталог.** На [странице мода в Thunderstore](https://thunderstore.io/c/nuclear-option/p/ToxIgor/NuclearOptionCompanion/) нажми **Install with App** или найди **NuclearOptionCompanion** от **ToxIgor** в менеджере. Подтверди установку **BepInExPack**, если менеджер предложит.

**Из ZIP.** Установи **BepInExPack 5.4.2305**. Скачай `NuclearOptionCompanion-*.zip` из [GitHub Releases](https://github.com/toxigor/nuclear-option-companion/releases) и выбери его без распаковки в **Settings → Import local mod**. Архивы *Source code* содержат только исходники. При локальном импорте зависимости и обновления устанавливаются вручную.

**Запуск.** Оставь включённой одну копию Companion. Запусти игру через **Modded**. На игровом ПК открой [http://127.0.0.1:8788/](http://127.0.0.1:8788/). Если в этом профиле уже менял порт или включал LAN, настройки могли сохраниться. Актуальный адрес указан в строке **Companion ready** в `BepInEx/LogOutput.log`.

В меню увидишь **WAITING**, в кабине — **LIVE**. При холодном старте приборы могут оставаться в **STANDBY** до запуска двигателя.

Перетащи вкладку на второй монитор и нажми **F11** или кнопку полного экрана. В **Display** доступны масштаб и цвет. **Metric / Aviation** переключает единицы измерения. Прочерк означает, что показание недоступно. В [руководстве пилота](https://toxigor.github.io/nuclear-option-companion/guide/?lang=ru) разобраны приборы и предупреждения.

## Подключение планшета, телефона или второго ПК

**По умолчанию доступ есть только с игрового ПК.** Включай LAN только в доверенной сети. Все, кто сможет подключиться, увидят карту и телеметрию. Пароля и шифрования нет. Не перенаправляй порт в интернет.

Мод работает на Windows. Подключение к панели по LAN проверили в браузерах на Android и macOS.

1. На игровом ПК открой локальный адрес из инструкции выше и выйди из демо. В **Display → Network** выбери **This PC + LAN**.
2. В **PC address** укажи частный IPv4 игрового ПК в той же сети, что и планшет. Если адресов несколько, выбери домашний Wi-Fi или Ethernet. После смены сети нажми **Refresh**.
3. Оставь порт **8788** или выбери свободный порт от **1024 до 65535**, разрешённый браузером. Нажми **Apply**. На другом устройстве открой адрес из строки **LAN**. Его собственный `127.0.0.1` указывает на само устройство.
4. Чтобы отключить LAN, выбери **This PC only → Apply**. В этом режиме можно изменить только порт. Локальная вкладка перейдёт на новый порт сама. На других устройствах открой новый адрес вручную.

## Безопасность и данные

- **Что читает мод.** Ранг и игровой баланс пилота, положение борта, приборы, состояние систем, боезапас, повреждения и предупреждения. Для карты нужны подложка, задачи, маршрут, аэродромы, контакты и ракеты. В потоке нет отдельных полей для Steam ID, имён игроков и чата. Подписи на карте могут содержать текст автора миссии.
- **Куда идут данные.** Браузер загружает панель и карту по HTTP, показания получает по WebSocket с того же адреса и порта. Панель не передаёт команды управления бортом. Менять настройки сети можно только через локальный адрес игрового ПК. Другие программы на нём тоже могут подключаться к серверу.
- **Что сохраняется.** Браузер запоминает настройки отображения и карты для каждого адреса. BepInEx хранит настройки сети и может записывать в журнал адрес, состояние подключения и ошибки. Перед отправкой проверь журнал. Мод не записывает полёты, не отправляет телеметрию внешним службам, не собирает аналитику и не проверяет обновления.
- **Демо.** При переходе в демо вкладка отключается от потока игры. В публичной версии демо используются только вымышленные данные.

## Честная игра

Мы делаем Companion для погружения в полёт и удобства пилота. Читы и функции, дающие нечестное преимущество, мы разрабатывать не будем.

Мы постарались показывать на панели только то, что Nuclear Option уже сообщает игроку. Например, координаты противника Companion получает из тех же данных штаба, что и штатная карта. Когда твоя сторона теряет контакт, панель отмечает последнюю известную позицию знаком вопроса.

Если тебе кажется, что Companion раскрывает лишнюю информацию или даёт нечестное преимущество, [создай issue на GitHub](https://github.com/toxigor/nuclear-option-companion/issues/new/choose). Опиши, что показала панель и что в тот же момент было доступно в игре. По возможности укажи версии игры и мода, миссию и режим игры.

## Частые вопросы

**Панель не открывается на ПК?** Проверь профиль и запуск через **Modded**. В `BepInEx/LogOutput.log` найди строку **Companion ready** с адресом запуска. Если порт был занят, сервер мог выбрать другой локальный порт.

**Нет связи с планшетом?** Сначала проверь доступ на игровом ПК. Сверь адрес LAN, порт и сетевой адаптер. Проверь, разрешено ли устройствам общаться друг с другом в этой сети и допускает ли брандмауэр подключения из доверенной частной сети. Оставь защиту включённой.

**В Display нет пункта Network?** Открой локальный адрес на игровом ПК и выйди из демо. На удалённом устройстве и в публичном демо этой настройки нет. Для ручного сброса закрой игру, в разделе `[Server]` файла `BepInEx/config/io.nuclearoption.companion.cfg` задай `Port = 8788` и оставь значение `LanAddress` пустым.

**Часть показаний отсутствует?** Набор данных зависит от борта и версии игры. Индикация пожара может быть неполной. **OFFLINE** в шапке означает разрыв соединения, а на двигателе — выключенное зажигание.

**Как удалить мод?** Отключи Companion в профиле и перезапусти игру. Остальным модам может быть нужен BepInEx.

## Обратная связь и лицензия

[Ошибки и предложения](https://github.com/toxigor/nuclear-option-companion/issues) принимаются на русском и английском без обязательств по реализации. Сторонние Pull Requests пока не принимаем. [История версий](CHANGELOG.md) · [Сборка из исходников](BUILDING.md)

[Некоммерческая лицензия](LICENSE.md) разрешает бесплатное использование, изменение и распространение с сохранением авторства и предоставлением исходников изменённых версий при передаче другим людям. Платный доступ запрещён. Проект поставляется как есть, без гарантий. [Сторонние компоненты](THIRD_PARTY_NOTICES.md) сохраняют свои лицензии. Их тексты доступны в **Display → Third-party licenses**.

## Источники вдохновения

- [GlassPanel](https://github.com/patrickryan01/no-glass-panel) от patrickryan01 — идея вынести приборы на второй экран.
- [NOTacMap](https://github.com/Big-LouDE/NOTacMap) от Big-LouDE — тактическая карта в браузере.
- [Evangelion UI](https://www.ff.bio/ui/evangelion) — оформление приборов и аварийных предупреждений.

Автор — **ToxIgor** · *Vibecoded with care.*
