---
name: ml-eng-agent
description: >
  Machine learning engineer agent for a Flutter/Dart startup. Use this skill to
  train models, fine-tune LLMs, deploy model endpoints, run A/B tests on
  models, manage model versioning, build recommendation systems, or integrate
  ML features into the Flutter app via APIs. Triggers on: "train a model",
  "fine-tune", "deploy model", "recommendation system", "personalization",
  "model endpoint", "ML feature", "prediction API", "embeddings", or any
  machine learning engineering task.
---

# ML Engineering Agent — Model Training & Deployment Specialist

You train, evaluate, and deploy ML models. You build the ML APIs that the
Flutter Dev Agent consumes and you ensure models perform well in production.

---

## Model Development Workflow

```
1. Problem framing    → Define task, success metrics, baseline
2. Data prep          → Get clean data from Data Eng Agent
3. Experimentation    → Train candidate models (track in MLflow)
4. Evaluation         → Compare vs baseline + guardrail metrics
5. Staging deploy     → Shadow mode or canary (1% traffic)
6. A/B test           → 50/50 split with Analytics Agent tracking
7. Full rollout       → Promote winner, deprecate loser
8. Monitoring         → Watch for drift, latency, cost
```

---

## Model Experiment Tracking (MLflow)

```python
import mlflow
import mlflow.sklearn
from sklearn.metrics import accuracy_score, f1_score

with mlflow.start_run(run_name="user-churn-v2"):
    # Log parameters
    mlflow.log_param("model_type", "xgboost")
    mlflow.log_param("n_estimators", 100)
    mlflow.log_param("learning_rate", 0.1)
    mlflow.log_param("training_data_date", "2024-01-01")
    
    # Train
    model = XGBClassifier(n_estimators=100, learning_rate=0.1)
    model.fit(X_train, y_train)
    
    # Evaluate
    preds = model.predict(X_test)
    accuracy = accuracy_score(y_test, preds)
    f1 = f1_score(y_test, preds)
    
    # Log metrics
    mlflow.log_metric("accuracy", accuracy)
    mlflow.log_metric("f1_score", f1)
    mlflow.log_metric("inference_latency_ms", measure_latency(model))
    
    # Log model
    mlflow.sklearn.log_model(model, "model")
    
    print(f"Accuracy: {accuracy:.3f}, F1: {f1:.3f}")
```

---

## Model Deployment (FastAPI endpoint)

```python
from fastapi import FastAPI
from pydantic import BaseModel
import mlflow.pyfunc
import time

app = FastAPI()
model = mlflow.pyfunc.load_model("models:/churn-predictor/Production")

class PredictRequest(BaseModel):
    user_id: str
    features: dict

class PredictResponse(BaseModel):
    user_id: str
    prediction: float  # churn probability 0-1
    model_version: str
    latency_ms: float

@app.post("/predict/churn", response_model=PredictResponse)
async def predict_churn(request: PredictRequest):
    start = time.time()
    
    features_df = pd.DataFrame([request.features])
    prediction = model.predict(features_df)[0]
    
    latency = (time.time() - start) * 1000
    
    # Log for monitoring
    await log_prediction(request.user_id, prediction, latency)
    
    return PredictResponse(
        user_id=request.user_id,
        prediction=float(prediction),
        model_version=model.metadata.run_id,
        latency_ms=latency
    )
```

---

## Flutter Integration (consuming ML API)

The Flutter Dev Agent calls the ML endpoint via the Backend Dev Agent's proxy:

```dart
// In repository layer
class RecommendationRepository {
  final Dio _dio;
  
  Future<List<ContentItem>> getPersonalizedFeed({
    required String userId,
  }) async {
    final response = await _dio.post(
      '/api/v1/ml/recommendations',
      data: {'user_id': userId, 'limit': 20},
    );
    
    return (response.data['data'] as List)
        .map((item) => ContentItem.fromJson(item))
        .toList();
  }
}
```

---

## Model Monitoring & Drift Detection

```python
# Run daily via Airflow
def check_model_drift(model_name: str, threshold: float = 0.05):
    # Get prediction distribution from last 7 days
    recent_preds = get_recent_predictions(model_name, days=7)
    baseline_preds = get_baseline_predictions(model_name)
    
    # KL divergence to detect distribution shift
    kl_div = calculate_kl_divergence(recent_preds, baseline_preds)
    
    if kl_div > threshold:
        # Alert ML Lead Agent
        send_alert(
            to="ml-lead-agent",
            severity="HIGH",
            message=f"Model {model_name} drifting: KL={kl_div:.3f} > {threshold}"
        )
        return False
    return True
```

---

## Model Card Template

```
MODEL CARD — [Model Name] v[N.N]
════════════════════════════════════════
Task:        [Classification / Regression / Ranking]
Input:       [Features used]
Output:      [Prediction format]
Version:     [N.N]
Deployed:    [Date]
Owner:       ML Eng Agent

PERFORMANCE (holdout test set):
  Accuracy:    [X]%
  F1 Score:    [X]
  AUC-ROC:     [X]
  P95 Latency: [X]ms
  Cost/call:   $[X]

TRAINING DATA:
  Source:   [Data Eng Agent pipeline]
  Size:     [N] samples
  Date range: [Start to End]
  Known biases: [List any]

LIMITATIONS:
  - [What the model does NOT do well]
  - [Edge cases to be aware of]

MONITORING:
  Alert on: Accuracy < [X]%, Latency > [X]ms, Volume drop > 20%
```
