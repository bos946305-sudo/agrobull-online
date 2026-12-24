# Карта задач • AGROBULL

У 200 пунктов есть привязка к реализации. В их число входят элементы моделей, доработки существующих функций, визуальные детали и проверки качества. Самостоятельных игровых функций меньше. Две общие задачи и 200 пар «реализация / проверка» составляют 402 текстовых задания. Работа велась группами по плану BRIEF.ru. Формулировки в prompts.json уточнены с учётом реализации. Отдельных запусков модели по каждому пункту не было.

Обозначения показывают вид проверки. «Тест» означает прямую проверку логики, входных данных или сценария. «Осмотр» означает проверку на скриншоте, модели или видеокадре. «Код» означает, что найден путь в реализации, а для подтверждения результата нужен отдельный прогон. Поиск фрагмента сам по себе не засчитывается как функциональный тест.

## Салун

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 1 | Ночной фон с неоновым быком | Осмотр | [public/night.css](../public/night.css) |
| 2 | Локальный шрифт заголовка | Осмотр | [public/night.css](../public/night.css) |
| 3 | Локальная кириллица | Осмотр | [public/night.css](../public/night.css) |
| 4 | Раздельные цвета логотипа | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 5 | Новый контраст главного действия | Осмотр | [public/night.css](../public/night.css) |
| 6 | Встроенное поле имени | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 7 | Панель выбора режимов | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 8 | Скрыть боевые панели на главной | Осмотр | [public/night.css](../public/night.css) |
| 9 | Карточка выбранного героя с умением | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 10 | Вход без принудительной регистрации | Тест | [public/agro-account.js](../public/agro-account.js) |

## Управление

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 11 | Выбор шестёрки по портретам | Тест | [public/index.html](../public/index.html) |
| 12 | Индикатор активного портрета | Тест | [public/index.html](../public/index.html) |
| 13 | Предыдущий герой | Тест | [public/night-ui.js](../public/night-ui.js) |
| 14 | Следующий герой | Тест | [public/night-ui.js](../public/night-ui.js) |
| 15 | Стрелки клавиатуры в меню | Тест | [public/night-ui.js](../public/night-ui.js) |
| 16 | Запоминание героя | Тест | [public/index.html](../public/index.html) |
| 17 | Быстрый доступ к гардеробу героя | Тест | [public/night-ui.js](../public/night-ui.js) |
| 18 | Справка с правилами | Тест | [public/night-ui.js](../public/night-ui.js) |
| 19 | Навигация Escape | Тест | [public/night-ui.js](../public/night-ui.js) |
| 20 | Видимый фокус клавиатуры | Тест | [public/night.css](../public/night.css) |

## Комнаты

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 21 | Создание закрытого стола | Тест | [public/index.html](../public/index.html) |
| 22 | Вход по очищенному коду | Тест | [public/night-core.js](../public/night-core.js) |
| 23 | Автоподстановка кода по ссылке | Тест | [public/night-ui.js](../public/night-ui.js) |
| 24 | Автоподтверждение кода Enter | Тест | [public/night-ui.js](../public/night-ui.js) |
| 25 | Копирование приглашения | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 26 | Системная отправка приглашения | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 27 | Число занятых мест | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 28 | Счётчик готовности | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 29 | Настройки ботов с главной | Тест | [public/night-ui.js](../public/night-ui.js) |
| 30 | Кнопка запуска с ботами по выбору | Тест | [public/agro-bots.js](../public/agro-bots.js) |

## Подбор

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 31 | Быстрая игра в карты | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 32 | Быстрые кости | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 33 | Кнопка рейтинга | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 34 | Вход в турниры | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 35 | Классическая тренировка | Тест | [public/night-ui.js](../public/night-ui.js) |
| 36 | Дуэль один на один | Тест | [public/night-ui.js](../public/night-ui.js) |
| 37 | Тренировка втроём | Тест | [public/night-ui.js](../public/night-ui.js) |
| 38 | Лёгкая практика | Тест | [public/night-ui.js](../public/night-ui.js) |
| 39 | Сложная практика | Тест | [public/night-ui.js](../public/night-ui.js) |
| 40 | Сброс незаконченного старта | Тест | [public/agro-bots.js](../public/agro-bots.js) |

## Рэд

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 41 | Лисья голова | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 42 | Острые двухцветные уши | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 43 | Щёчные пряди | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 44 | Контрастная морда | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 45 | Кожаная куртка | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 46 | Красный шейный платок | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 47 | Латунные застёжки | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 48 | Сапоги с манжетами | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 49 | Перчатки с пальцами | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 50 | Портрет Рэда из Blender | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |

## Вега

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 51 | Голова полярной совы | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 52 | Сердцевидная маска | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 53 | Янтарные глаза | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 54 | Двухчастный клюв | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 55 | Перьевые брови | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 56 | Тёмная накидка | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 57 | Бирюзовые вставки | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 58 | Золотой медальон | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 59 | Многослойный воротник | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |
| 60 | Портрет Веги из Blender | Осмотр | [scripts/build-night-cast.py](../scripts/build-night-cast.py) |

## Скелеты

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 61 | Общие веса Рэда для скинов | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 62 | Общие веса Веги для скинов | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 63 | Независимые кости клона | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 64 | Индивидуальная фаза дыхания | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 65 | Плавный подъём плеч | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 66 | Микродвижения головы | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 67 | Взгляд на ходящего | Тест | [public/agro-character-anim.js](../public/agro-character-anim.js) |
| 68 | Моргание новых героев | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 69 | Движение зрачков новых героев | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 70 | Реакция челюсти новых героев | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |

## Реакции

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 71 | Кивок при ходе | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 72 | Наклон при выкладке | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 73 | Резкий поворот при проверке | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 74 | Отдача при разоблачении | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 75 | Сожаление при ошибке | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 76 | Мольба с опусканием головы | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 77 | Движение при подгляде | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 78 | Балансирование верхом | Тест | [public/index.html](../public/index.html) |
| 79 | Победный жест | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 80 | Сохранение поз при падении FPS | Тест | [public/agro-character-anim.js](../public/agro-character-anim.js) |

## Озвучка

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 81 | Набор фраз первого героя | Тест | [public/night-core.js](../public/night-core.js) |
| 82 | Набор фраз второго героя | Тест | [public/night-core.js](../public/night-core.js) |
| 83 | Набор фраз третьего героя | Тест | [public/night-core.js](../public/night-core.js) |
| 84 | Набор фраз четвёртого героя | Тест | [public/night-core.js](../public/night-core.js) |
| 85 | Фразы Рэда | Тест | [public/night-core.js](../public/night-core.js) |
| 86 | Фразы Веги | Тест | [public/night-core.js](../public/night-core.js) |
| 87 | Субтитры с именем | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 88 | Подбор русского голоса | Тест | [public/night-ui.js](../public/night-ui.js) |
| 89 | Регулировка громкости речи | Тест | [public/night-ui.js](../public/night-ui.js) |
| 90 | Защита от повторных событий | Тест | [public/night-core.js](../public/night-core.js) |

## Аудио

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 91 | Шорох карт | Тест | [public/night-ui.js](../public/night-ui.js) |
| 92 | Стук стола | Тест | [public/night-ui.js](../public/night-ui.js) |
| 93 | Сигнал хода | Тест | [public/night-ui.js](../public/night-ui.js) |
| 94 | Звук старта родео | Тест | [public/night-ui.js](../public/night-ui.js) |
| 95 | Звук разоблачения | Тест | [public/night-ui.js](../public/night-ui.js) |
| 96 | Звук ошибочной проверки | Тест | [public/night-ui.js](../public/night-ui.js) |
| 97 | Сигнал победы | Тест | [public/night-ui.js](../public/night-ui.js) |
| 98 | Регулятор эффектов | Тест | [public/night-ui.js](../public/night-ui.js) |
| 99 | Отдельный выключатель речи | Тест | [public/night-ui.js](../public/night-ui.js) |
| 100 | Пауза звуков при сворачивании | Тест | [public/night-ui.js](../public/night-ui.js) |

## Новые правила

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 101 | Спринт в приватной комнате | Тест | [public/agro-meta.js](../public/agro-meta.js) |
| 102 | Раздача трёх карт | Тест | [server.js](../server.js) |
| 103 | Один выезд до поражения | Тест | [server.js](../server.js) |
| 104 | Спринт без спецкарт | Тест | [server-specials.js](../server-specials.js) |
| 105 | Ограничение рейтинга классикой | Тест | [server-specials.js](../server-specials.js) |
| 106 | Личная замена карты Рэда | Тест | [server.js](../server.js) |
| 107 | Серверный резерв колоды | Тест | [server.js](../server.js) |
| 108 | Частная разведка Веги | Тест | [server.js](../server.js) |
| 109 | Второе умение Рэда | Тест | [server-abilities.js](../server-abilities.js) |
| 110 | Второе умение Веги | Тест | [server-abilities.js](../server-abilities.js) |

## Мастерская

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 111 | Фильтр по коллекции | Тест | [public/night-core.js](../public/night-core.js) |
| 112 | Фильтр доступных цен | Тест | [public/night-core.js](../public/night-core.js) |
| 113 | Фильтр кристаллов | Тест | [public/night-core.js](../public/night-core.js) |
| 114 | Поиск по названию | Тест | [public/night-ui.js](../public/night-ui.js) |
| 115 | Сброс фильтров | Тест | [public/night-ui.js](../public/night-ui.js) |
| 116 | Понятное пустое состояние | Тест | [public/night-ui.js](../public/night-ui.js) |
| 117 | Счётчик найденного | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 118 | Примерка Рэда | Тест | [public/agro-preview.js](../public/agro-preview.js) |
| 119 | Примерка Веги | Тест | [public/agro-preview.js](../public/agro-preview.js) |
| 120 | Сброс поворота | Тест | [public/agro-preview.js](../public/agro-preview.js) |

## Летопись

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 121 | Журнал публичных ходов | Тест | [public/night-core.js](../public/night-core.js) |
| 122 | Запись смены раунда | Тест | [public/night-core.js](../public/night-core.js) |
| 123 | Имена при проверке | Тест | [public/night-core.js](../public/night-core.js) |
| 124 | Участник родео | Тест | [public/night-core.js](../public/night-core.js) |
| 125 | Отметка спасения | Тест | [public/night-core.js](../public/night-core.js) |
| 126 | Отметка реванша | Тест | [public/night-core.js](../public/night-core.js) |
| 127 | Удаление дублей | Тест | [public/night-core.js](../public/night-core.js) |
| 128 | Ограничение истории | Тест | [public/night-core.js](../public/night-core.js) |
| 129 | Копирование сводки | Тест | [public/night-ui.js](../public/night-ui.js) |
| 130 | Последняя партия локально | Тест | [public/night-ui.js](../public/night-ui.js) |

## Карты

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 131 | Портреты в HUD | Тест | [public/index.html](../public/index.html) |
| 132 | Выбор карт цифрами | Тест | [public/index.html](../public/index.html) |
| 133 | Снятие выбора с Escape | Тест | [public/index.html](../public/index.html) |
| 134 | Обозначение масти быка | Осмотр | [public/index.html](../public/index.html) |
| 135 | Подсветка выбранных карт | Тест | [public/night.css](../public/night.css) |
| 136 | Счётчик выбранного | Тест | [public/index.html](../public/index.html) |
| 137 | Блокировка в ожидании решения | Тест | [public/index.html](../public/index.html) |
| 138 | Верная подсказка защиты | Тест | [public/index.html](../public/index.html) |
| 139 | Запрет мольбы без способностей | Тест | [server.js](../server.js) |
| 140 | Текстовый подгляд при потере графики | Тест | [public/index.html](../public/index.html) |

## Сеть

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 141 | Индикация разрыва внутри матча | Тест | [public/agro-resume.js](../public/agro-resume.js) |
| 142 | Отсчёт окна возврата | Тест | [public/agro-resume.js](../public/agro-resume.js) |
| 143 | Обновление отметки активной сессии | Тест | [public/agro-resume.js](../public/agro-resume.js) |
| 144 | Отмена устаревшего таймера разрыва | Тест | [server-resilience.js](../server-resilience.js) |
| 145 | Сброс при неудаче возврата | Тест | [public/agro-resume.js](../public/agro-resume.js) |
| 146 | Сброс при замещении клиента | Тест | [public/agro-resume.js](../public/agro-resume.js) |
| 147 | Блокировка повторного запроса микрофона | Тест | [public/agro-voice.js](../public/agro-voice.js) |
| 148 | Ручное восстановление голоса | Тест | [public/agro-voice.js](../public/agro-voice.js) |
| 149 | Сохранение mute при восстановлении | Тест | [public/agro-voice.js](../public/agro-voice.js) |
| 150 | Отмена микрофона при выходе | Тест | [public/agro-voice.js](../public/agro-voice.js) |

## Графика

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 151 | Восстановление после отказа WebGL | Тест | [public/index.html](../public/index.html) |
| 152 | Кнопка повторного запуска 3D | Тест | [public/index.html](../public/index.html) |
| 153 | Ограничение повторных ошибок расширения | Тест | [public/index.html](../public/index.html) |
| 154 | Метрика среднего FPS | Тест | [public/night-core.js](../public/night-core.js) |
| 155 | Метрика p95 кадра | Тест | [public/night-core.js](../public/night-core.js) |
| 156 | Метрика p99 кадра | Тест | [public/night-core.js](../public/night-core.js) |
| 157 | Счётчик кадров свыше 50 мс | Тест | [public/night-core.js](../public/night-core.js) |
| 158 | Размер реального буфера | Тест | [public/night-ui.js](../public/night-ui.js) |
| 159 | Сброс замеров после сворачивания | Тест | [public/night-ui.js](../public/night-ui.js) |
| 160 | Копирование диагностики | Тест | [public/night-ui.js](../public/night-ui.js) |

## Оформление стола

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 161 | Изумрудное сукно | Тест | [public/night-ui.js](../public/night-ui.js) |
| 162 | Бордовое сукно | Тест | [public/night-ui.js](../public/night-ui.js) |
| 163 | Синее сукно | Тест | [public/night-ui.js](../public/night-ui.js) |
| 164 | Смена сукна за столом | Тест | [public/night-ui.js](../public/night-ui.js) |
| 165 | Сохранение оформления | Тест | [public/night-ui.js](../public/night-ui.js) |
| 166 | Уменьшение движения | Тест | [public/agro-native-rig.js](../public/agro-native-rig.js) |
| 167 | Субтитры без звука | Осмотр | [public/night-ui.js](../public/night-ui.js) |
| 168 | Крупный текст | Тест | [public/night.css](../public/night.css) |
| 169 | Повышенный контраст карт | Тест | [public/night.css](../public/night.css) |
| 170 | Сброс настроек салуна | Тест | [public/night-ui.js](../public/night-ui.js) |

## Мобильная версия

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 171 | Компоновка 360 px | Осмотр | [public/night.css](../public/night.css) |
| 172 | Компоновка 390 px | Осмотр | [public/night.css](../public/night.css) |
| 173 | Горизонтальный телефон | Осмотр | [public/night.css](../public/night.css) |
| 174 | Учёт вырезов экрана | Тест | [public/night.css](../public/night.css) |
| 175 | Прокрутка короткого экрана | Осмотр | [public/night.css](../public/night.css) |
| 176 | Компактный выбор героя | Осмотр | [public/night.css](../public/night.css) |
| 177 | Доступные касания основных кнопок | Осмотр | [public/night.css](../public/night.css) |
| 178 | Двухколоночный широкий экран | Осмотр | [public/night.css](../public/night.css) |
| 179 | Адаптивная панель истории | Тест | [public/night.css](../public/night.css) |
| 180 | Перенос длинных имён | Тест | [public/night.css](../public/night.css) |

## Короткая игра

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 181 | Локальный режим чтения блефа | Тест | [public/night-ui.js](../public/night-ui.js) |
| 182 | Серия из пяти задач | Тест | [public/night-core.js](../public/night-core.js) |
| 183 | Выбор доверия | Тест | [public/night-ui.js](../public/night-ui.js) |
| 184 | Выбор проверки | Тест | [public/night-ui.js](../public/night-ui.js) |
| 185 | Явное раскрытие карт | Тест | [public/night-ui.js](../public/night-ui.js) |
| 186 | Разбор правильного ответа | Тест | [public/night-core.js](../public/night-core.js) |
| 187 | Подсчёт очков | Тест | [public/night-ui.js](../public/night-ui.js) |
| 188 | Лучший результат | Тест | [public/night-ui.js](../public/night-ui.js) |
| 189 | Новая серия | Тест | [public/night-ui.js](../public/night-ui.js) |
| 190 | Выход без изменения кошелька | Тест | [scripts/test-night-browser.py](../scripts/test-night-browser.py) |

## Контроль качества

| № | Пункт | Проверка | Файл |
|---|---|---|---|
| 191 | Проверка шести GLB | Тест | [scripts/test-preview.js](../scripts/test-preview.js) |
| 192 | Проверка 72 образов | Тест | [scripts/test-preview.js](../scripts/test-preview.js) |
| 193 | Проверка весов новых скелетов | Тест | [scripts/test-preview.js](../scripts/test-preview.js) |
| 194 | Тесты спринта | Тест | [scripts/test-night-live.js](../scripts/test-night-live.js) |
| 195 | Тесты новых способностей | Тест | [scripts/test-night-live.js](../scripts/test-night-live.js) |
| 196 | Тест возврата в комнату | Тест | [scripts/test-night-live.js](../scripts/test-night-live.js) |
| 197 | Тест метрик кадров | Тест | [scripts/test-night.js](../scripts/test-night.js) |
| 198 | Тест приватности истории | Тест | [scripts/test-night.js](../scripts/test-night.js) |
| 199 | Тест логики тренировки | Тест | [scripts/test-night.js](../scripts/test-night.js) |
| 200 | Проверка сборки из архива | Тест | [docs/TESTS.ru.md](../docs/TESTS.ru.md) |
