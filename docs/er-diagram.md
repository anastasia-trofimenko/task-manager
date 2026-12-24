# ER-диаграмма

![ER-диаграмма](er-diagram.drawio.svg)

Редактируемый SVG: откройте файл в diagrams.net через File → Open from → Device. Ниже сохранена текстовая модель Mermaid.

```mermaid
erDiagram
    USER ||--o| DRAFT : owns
    USER ||--o{ PLAN : owns
    TEAM ||--o{ TASK_TEMPLATE : groups
    CATEGORY ||--o{ TASK_TEMPLATE : classifies
    PROJECT ||--o{ TASK_TEMPLATE : includes
    DRAFT ||--o{ DRAFT_ITEM : contains
    TASK_TEMPLATE ||--o{ DRAFT_ITEM : selected
    PLAN ||--o{ PLAN_ITEM : contains
    TASK_TEMPLATE ||--o{ PLAN_ITEM : references
    USER {
        bigint id PK
        string username UK
        string password
        boolean is_staff
    }
    TEAM {
        bigint id PK
        string name UK
    }
    CATEGORY {
        bigint id PK
        string name UK
    }
    PROJECT {
        bigint id PK
        string name UK
    }
    TASK_TEMPLATE {
        bigint id PK
        string code UK
        string title
        text description
        bigint team_id FK
        bigint category_id FK
        bigint project_id FK
        string priority
        int minutes
        int available
    }
    DRAFT {
        bigint id PK
        bigint user_id FK,UK
    }
    DRAFT_ITEM {
        bigint id PK
        bigint draft_id FK
        bigint task_id FK
        int quantity
    }
    PLAN {
        bigint id PK
        bigint user_id FK
        date date
        date due_date
        string status
    }
    PLAN_ITEM {
        bigint id PK
        bigint plan_id FK
        bigint task_id FK
        string title
        int quantity
        int minutes
    }
```

Справочники нормализованы; пары draft/task и plan/task уникальны. В PlanItem хранятся снимки названия и времени, чтобы изменения каталога не влияли на историю. Пароли хранятся в виде хешей Django. План имеет одного исполнителя; черновик — не более одного на пользователя. Срок не раньше даты создания. Количество и время положительны.
