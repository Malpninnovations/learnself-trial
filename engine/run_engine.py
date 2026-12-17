#!/usr/bin/env python3
"""Run one engine pass against Supabase. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from learnself_engine.runner import rest_caller, run  # noqa: E402

print(run(rest_caller(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])))
