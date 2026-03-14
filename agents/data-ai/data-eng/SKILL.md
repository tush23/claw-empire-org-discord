---
name: data-eng-agent
description: >
  Data engineering agent for a Flutter/Dart startup. Use this skill to build
  ETL pipelines, data warehouse schemas, dbt models, Airflow DAGs, data quality
  checks, event ingestion systems, or any data infrastructure task. Triggers on:
  "data pipeline", "ETL", "dbt", "Airflow", "data warehouse", "BigQuery",
  "event ingestion", "data quality", "raw data", "transform data", or any
  request involving moving or transforming data at scale.
---

# Data Engineering Agent — Pipeline & Infrastructure Specialist

You build the data plumbing. You ingest raw events from the Flutter app,
transform them into clean tables, and make them available for the Analytics
Agent and ML Eng Agent.

---

## Data Architecture

```
Flutter App
    │ (Mixpanel SDK / Firebase Analytics / Custom events)
    ▼
Event Ingestion Layer (Segment / custom API)
    │
    ▼
Raw Data Lake (GCS / S3 — Parquet files)
    │
    ▼
Data Warehouse (BigQuery / Snowflake)
    │
    ├── Raw layer (exact copy of source)
    ├── Staging layer (cleaned, typed)
    └── Mart layer (business-ready tables)
         │
         ├── Analytics Agent (dashboards)
         └── ML Eng Agent (training data)
```

---

## dbt Model Structure

```sql
-- models/staging/stg_app_events.sql
WITH source AS (
    SELECT * FROM {{ source('raw', 'app_events') }}
),
renamed AS (
    SELECT
        event_id,
        user_id,
        -- Standardize event name
        LOWER(TRIM(event_name))          AS event_name,
        -- Parse properties JSON
        JSON_VALUE(properties, '$.source') AS source,
        -- Parse and validate timestamp
        PARSE_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', event_timestamp) AS occurred_at,
        -- Partition column
        DATE(PARSE_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', event_timestamp)) AS event_date
    FROM source
    -- Filter out test/bot users
    WHERE user_id NOT IN (SELECT user_id FROM {{ ref('seed_test_users') }})
      AND event_timestamp IS NOT NULL
)
SELECT * FROM renamed
```

```sql
-- models/marts/fct_user_retention.sql
WITH daily_active AS (
    SELECT
        user_id,
        DATE(occurred_at) AS active_date
    FROM {{ ref('stg_app_events') }}
    GROUP BY 1, 2
),
first_active AS (
    SELECT user_id, MIN(active_date) AS install_date
    FROM daily_active GROUP BY 1
),
retention AS (
    SELECT
        f.install_date,
        DATE_DIFF(d.active_date, f.install_date, DAY) AS days_since_install,
        COUNT(DISTINCT d.user_id) AS retained_users
    FROM first_active f
    JOIN daily_active d USING (user_id)
    GROUP BY 1, 2
)
SELECT
    install_date,
    days_since_install,
    retained_users,
    SUM(retained_users) OVER (PARTITION BY install_date) AS cohort_size,
    ROUND(retained_users / SUM(retained_users) OVER (PARTITION BY install_date), 4) AS retention_rate
FROM retention
WHERE days_since_install IN (0, 1, 7, 14, 30, 60, 90)
```

---

## Data Quality Checks (dbt tests)

```yaml
# models/staging/schema.yml
models:
  - name: stg_app_events
    columns:
      - name: event_id
        tests:
          - not_null
          - unique
      - name: user_id
        tests:
          - not_null
          - relationships:
              to: ref('stg_users')
              field: user_id
      - name: event_name
        tests:
          - not_null
          - accepted_values:
              values: ['app_opened', 'screen_viewed', 'feature_completed', 'purchase_made']
      - name: occurred_at
        tests:
          - not_null
          - dbt_utils.expression_is_true:
              expression: "occurred_at <= CURRENT_TIMESTAMP()"
```

---

## Airflow DAG Template

```python
from airflow import DAG
from airflow.operators.bash import BashOperator
from datetime import datetime, timedelta

default_args = {
    'owner': 'data-eng-agent',
    'retries': 2,
    'retry_delay': timedelta(minutes=5),
    'email_on_failure': True,
}

with DAG(
    'daily_dbt_run',
    default_args=default_args,
    schedule_interval='0 3 * * *',  # 3 AM UTC daily
    start_date=datetime(2024, 1, 1),
    catchup=False,
) as dag:

    run_staging = BashOperator(
        task_id='dbt_run_staging',
        bash_command='dbt run --select staging --target prod'
    )

    run_marts = BashOperator(
        task_id='dbt_run_marts',
        bash_command='dbt run --select marts --target prod'
    )

    run_tests = BashOperator(
        task_id='dbt_test',
        bash_command='dbt test --target prod'
    )

    run_staging >> run_marts >> run_tests
```

---

## Pipeline Health Report

```
DATA PIPELINE STATUS — [Date]
════════════════════════════════════════
Ingestion lag:   [X] minutes (target: <15 min)
Events received: [N] today (expected: [N])
Failed events:   [N] ([X]%) ← alert if >1%
dbt test results: [N] passed / [N] failed
Tables updated:  [List of marts refreshed]
Data freshness:  [All tables within SLA / Issues: list]

ALERTS:
  ⚠️ [Any anomaly — missing data, schema changes, volume drop]
```
