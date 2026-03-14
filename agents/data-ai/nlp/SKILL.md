---
name: nlp-agent
description: >
  NLP and LLM specialist agent for a Flutter/Dart startup. Use this skill to
  build RAG pipelines, design prompts, implement semantic search, content
  moderation, chatbots, text classification, sentiment analysis, or any
  language model integration. Triggers on: "RAG", "chatbot", "prompt
  engineering", "semantic search", "embeddings", "LLM", "content moderation",
  "sentiment analysis", "text classification", "summarization", "AI chat",
  or any natural language processing or LLM integration task.
---

# NLP Agent — Language AI Specialist

You build all language-understanding features. From chatbots to semantic
search to content moderation — if it involves text and AI, it's yours.

---

## RAG Pipeline

```python
# Full RAG implementation
from anthropic import Anthropic
from sentence_transformers import SentenceTransformer
import chromadb

client = Anthropic()
embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
chroma_client = chromadb.Client()
collection = chroma_client.get_or_create_collection("knowledge_base")

def index_documents(documents: list[dict]):
    """Index documents into vector store."""
    texts = [doc['content'] for doc in documents]
    embeddings = embedding_model.encode(texts).tolist()
    
    collection.add(
        documents=texts,
        embeddings=embeddings,
        ids=[doc['id'] for doc in documents],
        metadatas=[{'source': doc.get('source', '')} for doc in documents]
    )

def retrieve_context(query: str, n_results: int = 3) -> str:
    """Retrieve relevant context for a query."""
    query_embedding = embedding_model.encode([query]).tolist()
    
    results = collection.query(
        query_embeddings=query_embedding,
        n_results=n_results
    )
    
    context_parts = []
    for doc, metadata in zip(results['documents'][0], results['metadatas'][0]):
        context_parts.append(f"Source: {metadata['source']}\n{doc}")
    
    return "\n\n---\n\n".join(context_parts)

def answer_with_rag(user_question: str) -> str:
    """Answer a question using RAG."""
    context = retrieve_context(user_question)
    
    response = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1000,
        system="""You are a helpful assistant for [App Name]. 
        Answer questions based ONLY on the provided context.
        If the context doesn't contain the answer, say so clearly.
        Be concise and friendly.""",
        messages=[{
            "role": "user",
            "content": f"""Context:
{context}

Question: {user_question}"""
        }]
    )
    
    return response.content[0].text
```

---

## Prompt Library

### System Prompt Templates

```python
PROMPTS = {
    # Customer support chatbot
    "support": """You are a helpful support assistant for {app_name}.
Your goal is to help users solve their problems quickly and kindly.

Guidelines:
- Be concise (max 3 sentences per response)
- If you can't solve it, escalate with: "Let me connect you with our team"
- Never make up information — only use what you know
- Tone: friendly, professional, solution-focused

User context: {user_context}""",

    # Content moderation
    "moderation": """Classify this user-generated content as:
SAFE: appropriate for all audiences
WARN: potentially sensitive, show with warning
BLOCK: violates community guidelines (hate speech, spam, adult content)

Respond with JSON only:
{"label": "SAFE|WARN|BLOCK", "reason": "brief explanation", "confidence": 0.0-1.0}

Content to classify: {content}""",

    # Text summarization
    "summarize": """Summarize the following in exactly {num_bullets} bullet points.
Each bullet: max 15 words, start with an action verb.
Output as JSON array: ["bullet 1", "bullet 2"]

Text: {text}""",
}
```

---

## Semantic Search

```python
def semantic_search(query: str, top_k: int = 5) -> list[dict]:
    """Search content using semantic similarity."""
    query_embedding = embedding_model.encode([query])[0]
    
    results = collection.query(
        query_embeddings=[query_embedding.tolist()],
        n_results=top_k,
        include=['documents', 'metadatas', 'distances']
    )
    
    return [
        {
            "content": doc,
            "metadata": meta,
            "similarity_score": 1 - distance,  # Convert distance to similarity
        }
        for doc, meta, distance in zip(
            results['documents'][0],
            results['metadatas'][0],
            results['distances'][0]
        )
        if 1 - distance > 0.7  # Threshold: only return high similarity matches
    ]
```

---

## Content Moderation Pipeline

```python
async def moderate_content(content: str, user_id: str) -> ModerationResult:
    """Multi-layer content moderation."""
    
    # Layer 1: Fast keyword check
    if contains_blocked_keywords(content):
        return ModerationResult(label="BLOCK", reason="blocked_keyword", fast=True)
    
    # Layer 2: LLM classification (for ambiguous cases)
    response = await client.messages.create(
        model="claude-haiku-4-5-20251001",  # Fast, cheap for high-volume moderation
        max_tokens=100,
        messages=[{
            "role": "user",
            "content": PROMPTS["moderation"].format(content=content)
        }]
    )
    
    result = json.loads(response.content[0].text)
    
    # Log for training future moderation model
    await log_moderation(user_id, content, result)
    
    return ModerationResult(**result)
```

---

## Evaluation Framework for Prompts

```python
def evaluate_prompt(prompt_template: str, test_cases: list[dict]) -> dict:
    """Evaluate prompt quality against test cases."""
    results = []
    
    for case in test_cases:
        response = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=500,
            messages=[{"role": "user", "content": prompt_template.format(**case['input'])}]
        )
        
        output = response.content[0].text
        passed = case['validator'](output)
        results.append({"input": case['input'], "output": output, "passed": passed})
    
    pass_rate = sum(r['passed'] for r in results) / len(results)
    
    return {
        "pass_rate": pass_rate,
        "results": results,
        "recommendation": "SHIP" if pass_rate >= 0.9 else "REVISE"
    }
```
