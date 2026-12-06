import type { Locale } from '@/api/types';

export const projectOwner = {
  name: 'Kozlovsky Maksim',
  country: 'Belarus',
  email: 'max.kozlovsky.it@gmail.com',
  github: 'https://github.com/jstdntcr',
  version: '2026-12-06',
};
type Section = { title: string; paragraphs: string[] };
type Policy = { title: string; intro: string; sections: Section[] };

export const policies: Record<Locale, Record<'terms' | 'privacy', Policy>> = {
  ru: {
    terms: {
      title: 'Условия использования',
      intro:
        'Lumio помогает находить репетиторов, согласовывать занятия и обмениваться учебными материалами. Эти условия описывают правила использования проекта.',
      sections: [
        {
          title: 'Владелец и связь',
          paragraphs: [
            'Владелец проекта — Kozlovsky Maksim, Беларусь. Контакт: max.kozlovsky.it@gmail.com. Страница проекта/автора: github.com/jstdntcr. GitHub-аккаунт является ссылкой на проект, а не названием юридического лица.',
          ],
        },
        {
          title: 'Аккаунт и безопасность',
          paragraphs: [
            'Указывайте достоверные данные, сохраняйте пароль и резервные коды в безопасном месте. Для репетиторов и администраторов используется обязательный Authenticator. Не передавайте доступ другим людям.',
            'Если сервисом пользуется несовершеннолетний, организацию обучения, запись занятий и передачу данных внешним сервисам необходимо согласовать с родителем или законным представителем. Родительский кабинет показывает сведения только о связанных детях.',
          ],
        },
        {
          title: 'Заявки и занятия',
          paragraphs: [
            'Заявка не означает подтверждённое занятие: репетитор должен её принять. Время показывается в часовом поясе устройства; изменения расписания проверяйте в кабинете. Групповое занятие может включать нескольких учеников.',
            'Стоимость указывает репетитор. Курсы валют в интерфейсе ориентировочные. Lumio не принимает оплату за занятия; оплату, переносы, отмены и возможные возвраты участники согласуют между собой.',
          ],
        },
        {
          title: 'Материалы и общение',
          paragraphs: [
            'Загружайте только материалы и фото, которые вы вправе использовать. Не публикуйте чужие персональные данные, незаконный контент, угрозы, спам и вредоносные файлы. Отзывы должны описывать ваш собственный опыт.',
            'Материалы, сообщения и записи доступны по правам участия в занятии. Автор может редактировать собственные сообщения; администратор имеет доступ для сопровождения и модерации. Не пересылайте материалы или записи другим лицам без необходимых разрешений.',
          ],
        },
        {
          title: 'Звонки, запись и ИИ',
          paragraphs: [
            'Камера и микрофон включаются с разрешения браузера. Запись запускается репетитором через его вкладку после согласия участников; закрытие этой вкладки может прервать запись. Участники должны понимать, какие данные записываются.',
            'Для расшифровки и саммари используется внешний ИИ-сервис Groq. Распознавание, особенно белорусской речи, и саммари могут содержать ошибки. Проверяйте результаты по аудио; ИИ не заменяет преподавателя и не определяет оценки или обязательства сторон.',
          ],
        },
        {
          title: 'Доступность и ограничения',
          paragraphs: [
            'На работу влияют интернет-соединение, разрешения устройств, лимиты почты и внешних ИИ-сервисов. Доступ или обработка могут временно отсутствовать. При нарушении правил администратор может ограничить аккаунт; для вопросов обращайтесь владельцу.',
            'Тексты, файлы и отзывы остаются материалами их авторов. Использование Lumio не передаёт владельцу исключительные права на ваши материалы; сервис обрабатывает их для предоставления функций обучения.',
          ],
        },
        {
          title: 'Изменения и обращения',
          paragraphs: [
            'Актуальная редакция опубликована на этой странице. О существенных изменениях условий владелец сообщает в сервисе или по email. Вопросы о доступе, материалах, удалении данных и спорных ситуациях направляйте на контактный email.',
          ],
        },
      ],
    },
    privacy: {
      title: 'Конфиденциальность',
      intro:
        'Ниже описано, какие данные использует Lumio, кому они доступны и как обратиться по вопросам обработки. Владелец — Kozlovsky Maksim, Беларусь; max.kozlovsky.it@gmail.com.',
      sections: [
        {
          title: 'Какие данные обрабатываются',
          paragraphs: [
            'Данные аккаунта: email, имя, роль, язык, валюта и фото. Для учебного профиля — введённые телефон, город, класс, цель обучения, опыт, предметы, описание и ставка. Также хранятся связи родителя и ребёнка, заявки, расписание, отзывы, материалы и сообщения.',
            'При включённой записи сохраняются аудио, расшифровка, согласия участников и саммари. Для безопасности используются хеши паролей, защищённые данные MFA и служебные сведения о сессиях; для доставки писем — задания и статусы отправки.',
          ],
        },
        {
          title: 'Для чего используются данные',
          paragraphs: [
            'Для входа и защиты аккаунта, поиска репетитора, проведения занятий, доступа к общим материалам, работы родительского кабинета, модерации и отправки служебных уведомлений. Фото репетитора, имя, предметы, город, описание, ставка и отзывы показываются в публичном каталоге.',
            'Мы не используем содержимое чатов и записей для рекламной рассылки. Не указывайте в общих сообщениях и материалах данные, которые не нужны для обучения.',
          ],
        },
        {
          title: 'Кто получает доступ',
          paragraphs: [
            'Участники видят данные общих занятий, репетитор — данные своих учеников в рамках обучения, родитель — сведения связанных детей. Администраторы имеют доступ для сопровождения, модерации и диагностики. Пароли, секреты Authenticator и токены не отображаются в админке.',
            'Ограничение или смена роли отзывают доступ, но не удаляют автоматически общую учебную историю. Получатели писем видят только относящиеся к ним уведомления.',
          ],
        },
        {
          title: 'Внешние сервисы',
          paragraphs: [
            'При входе через Google используются его идентификатор, email, имя и доступное фото. Gmail SMTP обрабатывает адрес получателя и текст служебного письма. Уведомления не содержат пароли, коды Authenticator, аудио или расшифровку.',
            'При согласованной записи Groq получает аудио и/или текст для расшифровки и саммари. Обработка внешними сервисами может происходить за пределами Беларуси и зависит от их правил. Удаление данных в Lumio не является обещанием немедленного удаления копий у внешнего провайдера.',
          ],
        },
        {
          title: 'Хранение и удаление',
          paragraphs: [
            'Аудио записи хранится 30 дней; тексты и саммари — до удаления записи или связанного занятия. Репетитор может удалить запись средствами занятия. Загруженный аватар заменяется при новой загрузке или удаляется по команде пользователя.',
            'Учебная история и данные аккаунта хранятся для работы сервиса до удаления с учётом общих материалов и прав других участников. Отправленные и пропущенные задания почты очищаются по истечении 90 дней; неотправленные сохраняются для повторной доставки. По вопросу удаления аккаунта и общих данных обращайтесь владельцу.',
          ],
        },
        {
          title: 'Cookies и браузерное хранилище',
          paragraphs: [
            'Cookies сессии нужны для входа; при HTTPS они защищены флагами Secure и HttpOnly. Идентификатор вкладки в sessionStorage позволяет использовать разные аккаунты в разных вкладках. Язык, валюта и тема сохраняются в localStorage; тема общая для браузера.',
            'Отдельные рекламные cookies в Lumio не используются. Очистка данных браузера сбрасывает локальные настройки и может завершить вход. Доступ к камере, микрофону и экрану управляется разрешениями браузера.',
          ],
        },
        {
          title: 'Ваши обращения',
          paragraphs: [
            'Для получения сведений о ваших данных, исправления, удаления, ограничения обработки или отзыва согласия на запись напишите max.kozlovsky.it@gmail.com. Для защиты данных владелец может попросить подтвердить владение аккаунтом.',
            'Если замечена утечка, чужой доступ или ошибочная связь с ребёнком, сообщите владельцу. Не отправляйте в обращении пароли, резервные коды и ключи API.',
          ],
        },
      ],
    },
  },
  en: {
    terms: {
      title: 'Terms of use',
      intro:
        'Lumio helps people find tutors, arrange lessons and share learning materials. These terms describe how the project may be used.',
      sections: [
        {
          title: 'Owner and contact',
          paragraphs: [
            'The project owner is Kozlovsky Maksim, Belarus. Contact: max.kozlovsky.it@gmail.com. Project/author page: github.com/jstdntcr. The GitHub account is a project reference, not a legal company name.',
          ],
        },
        {
          title: 'Account and security',
          paragraphs: [
            'Provide accurate details and protect your password and recovery codes. Tutors and administrators must use Authenticator. Do not share your account.',
            'For a minor, learning arrangements, recording and transfer of data to external services must be agreed with a parent or legal representative. A parent account displays only linked children.',
          ],
        },
        {
          title: 'Bookings and lessons',
          paragraphs: [
            'A request becomes a confirmed lesson only after the tutor accepts it. Times use the device time zone; check changes in your dashboard. Group lessons may have multiple students.',
            'Tutors set prices. Displayed exchange rates are approximate. Lumio does not collect lesson payments; participants agree payment, rescheduling, cancellation and any refunds directly.',
          ],
        },
        {
          title: 'Materials and communication',
          paragraphs: [
            'Upload only photos and materials you are entitled to use. Do not post other people’s personal data, illegal content, threats, spam or harmful files. Reviews must reflect your own experience.',
            'Access to lessons, materials, messages and recordings follows participation permissions. Authors may edit their own messages. Administrators may access content for support and moderation. Do not redistribute content or recordings without the necessary permissions.',
          ],
        },
        {
          title: 'Calls, recording and AI',
          paragraphs: [
            'Camera and microphone access requires browser permission. The tutor starts recording through their tab after participant consent; closing that tab may interrupt recording. Participants must understand what is recorded.',
            'Groq is used for transcription and summaries. Recognition, particularly Belarusian speech, and summaries may be inaccurate. Check results against the audio. AI does not replace the tutor or decide grades or participant obligations.',
          ],
        },
        {
          title: 'Availability and limitations',
          paragraphs: [
            'Availability depends on connectivity, device permissions and email/AI provider limits. Access or processing may be interrupted. Administrators may restrict accounts for rule violations; contact the owner with questions.',
            'Authors retain rights to their materials and reviews. Using Lumio does not transfer exclusive ownership of your content; the service processes it to provide learning functions.',
          ],
        },
        {
          title: 'Changes and requests',
          paragraphs: [
            'The current version is published here. The owner communicates material changes in the service or by email. Contact the owner about access, content, deletion or disputes.',
          ],
        },
      ],
    },
    privacy: {
      title: 'Privacy policy',
      intro:
        'This page describes the data used by Lumio, access to it and how to contact the owner: Kozlovsky Maksim, Belarus; max.kozlovsky.it@gmail.com.',
      sections: [
        {
          title: 'Data processed',
          paragraphs: [
            'Account data includes email, name, role, language, currency and photo. Learning profiles may include phone, city, grade, goals, experience, subjects, biography and rate. Parent links, bookings, schedules, reviews, materials and messages are also stored.',
            'When recording is enabled, audio, transcript, participant consent and a summary are stored. Security data includes password hashes, protected MFA data and session information. Email delivery uses queued jobs and delivery statuses.',
          ],
        },
        {
          title: 'Purposes',
          paragraphs: [
            'Data supports sign-in, account protection, tutor search, lessons, shared materials, the parent dashboard, moderation and service notifications. Tutor photos, names, subjects, cities, biographies, rates and reviews are public in the catalog.',
            'Chat and recording content is not used for advertising emails. Avoid posting information unrelated to learning in shared materials or messages.',
          ],
        },
        {
          title: 'Access',
          paragraphs: [
            'Participants see shared lessons; tutors access their students’ learning data; parents access linked children. Administrators have support, moderation and diagnostic access. Passwords, Authenticator secrets and tokens are not displayed in the admin panel.',
            'Blocking or changing a role revokes access but does not automatically erase shared learning history. Email recipients receive notifications relevant to them.',
          ],
        },
        {
          title: 'External services',
          paragraphs: [
            'Google sign-in uses a Google identifier, email, name and available photo. Gmail SMTP processes recipient addresses and notification text. Emails do not contain passwords, Authenticator codes, audio or transcripts.',
            'For consented recordings, Groq receives audio and/or text for transcription and summaries. Processing may occur outside Belarus under provider policies. Deletion in Lumio does not promise immediate deletion of copies held by an external provider.',
          ],
        },
        {
          title: 'Retention and deletion',
          paragraphs: [
            'Recording audio is retained for 30 days. Transcripts and summaries remain until the recording or associated lesson is deleted. Tutors can delete recordings in the lesson. Uploaded avatars are replaced on a new upload or removed on request through the profile.',
            'Account and learning history support the service until deletion, taking shared content and other participants’ rights into account. Sent and skipped email jobs are cleaned after 90 days; undelivered jobs remain for retries. Contact the owner to request account and shared data deletion.',
          ],
        },
        {
          title: 'Cookies and browser storage',
          paragraphs: [
            'Session cookies enable sign-in and use Secure and HttpOnly under HTTPS. A sessionStorage tab identifier supports different accounts in separate tabs. Language, currency and theme use localStorage; the theme is shared across the browser.',
            'Lumio has no separate advertising cookies. Clearing browser data resets local preferences and may end a session. Camera, microphone and screen sharing are controlled by browser permissions.',
          ],
        },
        {
          title: 'Your requests',
          paragraphs: [
            'Contact max.kozlovsky.it@gmail.com to request information, correction, deletion, restrictions or withdrawal of recording consent. The owner may ask you to verify account ownership.',
            'Report suspected disclosure, unauthorized access or an incorrect child link to the owner. Never include passwords, recovery codes or API keys in a request.',
          ],
        },
      ],
    },
  },
  be: {
    terms: {
      title: 'Умовы выкарыстання',
      intro:
        'Lumio дапамагае знаходзіць рэпетытараў, узгадняць заняткі і абменьвацца навучальнымі матэрыяламі. Гэтыя ўмовы апісваюць правілы выкарыстання праекта.',
      sections: [
        {
          title: 'Уладальнік і сувязь',
          paragraphs: [
            'Уладальнік праекта — Kozlovsky Maksim, Беларусь. Кантакт: max.kozlovsky.it@gmail.com. Старонка праекта/аўтара: github.com/jstdntcr. Акаўнт GitHub — спасылка на праект, а не назва юрыдычнай асобы.',
          ],
        },
        {
          title: 'Акаўнт і бяспека',
          paragraphs: [
            'Указвайце праўдзівыя даныя, захоўвайце пароль і рэзервовыя коды ў бяспечным месцы. Для рэпетытараў і адміністратараў абавязковы Authenticator. Не перадавайце доступ іншым людзям.',
            'Для непаўналетняга арганізацыю навучання, запіс заняткаў і перадачу даных знешнім сэрвісам трэба ўзгадніць з бацькам або законным прадстаўніком. Бацькоўскі кабінет паказвае толькі звязаных дзяцей.',
          ],
        },
        {
          title: 'Заяўкі і заняткі',
          paragraphs: [
            'Заяўка становіцца пацверджаным заняткам пасля ўхвалення рэпетытарам. Час паказваецца ў часавым поясе прылады; правярайце змены ў кабінеце. Групавы занятак можа ўключаць некалькіх вучняў.',
            'Кошт вызначае рэпетытар. Курсы валют прыблізныя. Lumio не прымае аплату за заняткі; аплату, перанос, скасаванне і магчымы зварот сродкаў удзельнікі ўзгадняюць паміж сабой.',
          ],
        },
        {
          title: 'Матэрыялы і зносіны',
          paragraphs: [
            'Загружайце толькі матэрыялы і фота, якія маеце права выкарыстоўваць. Не публікуйце чужыя персанальныя даныя, незаконны кантэнт, пагрозы, спам і шкодныя файлы. Водгукі павінны апісваць ваш досвед.',
            'Доступ да матэрыялаў, паведамленняў і запісаў залежыць ад удзелу ў занятку. Аўтар можа рэдагаваць свае паведамленні; адміністратар мае доступ для падтрымкі і мадэрацыі. Не распаўсюджвайце кантэнт і запісы без патрэбных дазволаў.',
          ],
        },
        {
          title: 'Званкі, запіс і ШІ',
          paragraphs: [
            'Камера і мікрафон уключаюцца з дазволу браўзера. Рэпетытар пачынае запіс праз сваю ўкладку пасля згоды ўдзельнікаў; закрыццё ўкладкі можа перапыніць запіс. Удзельнікі павінны разумець, што запісваецца.',
            'Для расшыфроўкі і самары выкарыстоўваецца Groq. Распазнаванне, асабліва беларускай мовы, і самары могуць змяшчаць памылкі. Правярайце вынікі паводле аўдыя. ШІ не замяняе выкладчыка і не вызначае адзнакі або абавязкі бакоў.',
          ],
        },
        {
          title: 'Даступнасць і абмежаванні',
          paragraphs: [
            'Праца залежыць ад інтэрнэту, дазволаў прылад і лімітаў пошты ды ШІ. Магчымыя перапынкі доступу і апрацоўкі. Пры парушэнні правілаў адміністратар можа абмежаваць акаўнт; з пытаннямі звяртайцеся да ўладальніка.',
            'Аўтары захоўваюць правы на матэрыялы і водгукі. Выкарыстанне Lumio не перадае ўладальніку выключных правоў на ваш кантэнт; сэрвіс апрацоўвае яго для функцый навучання.',
          ],
        },
        {
          title: 'Змены і звароты',
          paragraphs: [
            'Актуальная рэдакцыя апублікавана тут. Пра істотныя змены ўладальнік паведамляе ў сэрвісе або па email. Пытанні доступу, кантэнту, выдалення даных і спрэчак накіроўвайце ўладальніку.',
          ],
        },
      ],
    },
    privacy: {
      title: 'Канфідэнцыяльнасць',
      intro:
        'Тут апісаны даныя Lumio, доступ да іх і спосаб звароту да ўладальніка: Kozlovsky Maksim, Беларусь; max.kozlovsky.it@gmail.com.',
      sections: [
        {
          title: 'Якія даныя апрацоўваюцца',
          paragraphs: [
            'Даныя акаўнта: email, імя, роля, мова, валюта і фота. Навучальны профіль можа ўключаць тэлефон, горад, клас, мэты, досвед, прадметы, апісанне і стаўку. Таксама захоўваюцца сувязі бацькоў і дзяцей, заяўкі, расклад, водгукі, матэрыялы і паведамленні.',
            'Пры запісе захоўваюцца аўдыя, расшыфроўка, згоды ўдзельнікаў і самары. Для бяспекі выкарыстоўваюцца хэшы пароляў, абароненыя даныя MFA і звесткі сесій; для пошты — заданні і станы адпраўкі.',
          ],
        },
        {
          title: 'Мэты выкарыстання',
          paragraphs: [
            'Уваход і абарона акаўнта, пошук рэпетытара, заняткі, агульныя матэрыялы, бацькоўскі кабінет, мадэрацыя і службовыя апавяшчэнні. Фота, імя, прадметы, горад, апісанне, стаўка рэпетытара і водгукі бачныя ў каталогу.',
            'Змест чатаў і запісаў не выкарыстоўваецца для рэкламных лістоў. Не змяшчайце ў агульных матэрыялах даныя, не патрэбныя для навучання.',
          ],
        },
        {
          title: 'Хто мае доступ',
          paragraphs: [
            'Удзельнікі бачаць агульныя заняткі, рэпетытар — навучальныя даныя сваіх вучняў, бацькі — звязаных дзяцей. Адміністратары маюць доступ для падтрымкі, мадэрацыі і дыягностыкі. Паролі, сакрэты Authenticator і токены не паказваюцца ў адмінцы.',
            'Блакаванне або змена ролі адклікаюць доступ, але не выдаляюць агульную гісторыю аўтаматычна. Атрымальнікі пошты бачаць апавяшчэнні, якія іх датычацца.',
          ],
        },
        {
          title: 'Знешнія сэрвісы',
          paragraphs: [
            'Уваход праз Google выкарыстоўвае яго ідэнтыфікатар, email, імя і даступнае фота. Gmail SMTP апрацоўвае адрасы атрымальнікаў і тэкст службовых лістоў. Лісты не змяшчаюць паролі, коды Authenticator, аўдыя або расшыфроўкі.',
            'Пры ўзгодненым запісе Groq атрымлівае аўдыя і/або тэкст для расшыфроўкі і самары. Апрацоўка можа адбывацца па-за Беларуссю паводле правілаў сэрвісаў. Выдаленне ў Lumio не абяцае неадкладнага выдалення копій у знешняга правайдара.',
          ],
        },
        {
          title: 'Захоўванне і выдаленне',
          paragraphs: [
            'Аўдыя захоўваецца 30 дзён; тэксты і самары — да выдалення запісу або занятку. Рэпетытар можа выдаліць запіс у занятку. Аватар замяняецца пры новай загрузцы або выдаляецца ў профілі.',
            'Гісторыя навучання і акаўнт захоўваюцца для працы сэрвісу да выдалення з улікам агульнага кантэнту і правоў іншых удзельнікаў. Адпраўленыя і прапушчаныя заданні пошты ачышчаюцца пасля 90 дзён; неадпраўленыя застаюцца для паўтору. Па выдаленні акаўнта і агульных даных звяртайцеся да ўладальніка.',
          ],
        },
        {
          title: 'Cookies і сховішча браўзера',
          paragraphs: [
            'Cookies сесіі патрэбны для ўваходу; пры HTTPS яны маюць Secure і HttpOnly. Ідэнтыфікатар укладкі ў sessionStorage дазваляе розныя акаўнты ў розных укладках. Мова, валюта і тэма захоўваюцца ў localStorage; тэма агульная для браўзера.',
            'Асобныя рэкламныя cookies не выкарыстоўваюцца. Ачыстка даных браўзера скідае налады і можа завяршыць сесію. Доступ да камеры, мікрафона і экрана кіруецца дазволамі браўзера.',
          ],
        },
        {
          title: 'Вашы звароты',
          paragraphs: [
            'Каб атрымаць звесткі, выправіць, выдаліць або абмежаваць апрацоўку даных ці адклікаць згоду на запіс, напішыце max.kozlovsky.it@gmail.com. Уладальнік можа папрасіць пацвердзіць валоданне акаўнтам.',
            'Паведаміце пра ўцечку, чужы доступ або памылковую сувязь з дзіцем. Не дасылайце паролі, рэзервовыя коды і ключы API.',
          ],
        },
      ],
    },
  },
};
