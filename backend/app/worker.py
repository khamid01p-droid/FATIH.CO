import asyncio

from app.notifications import worker_loop

if __name__ == "__main__":
    asyncio.run(worker_loop())
