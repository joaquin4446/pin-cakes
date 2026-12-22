import pytest

from app.core.config import Settings
from scripts.seed_catalog import require_local_nonproduction


@pytest.mark.parametrize(
    "uri",
    [
        "mongodb://localhost:27017/",
        "mongodb://127.1.2.3:27017/",
        "mongodb://[::1]:27017/",
    ],
)
@pytest.mark.parametrize("suffix", ["_demo", "_dev", "_test"])
def test_seed_guard_accepts_loopback_and_nonproduction_database(uri, suffix):
    require_local_nonproduction(
        Settings(
            mongodb_uri=uri,
            mongodb_database=f"pin_cakes{suffix}",
            environment="development",
            _env_file=None,
        )
    )


@pytest.mark.parametrize("hostname", ["0.0.0.0", "::", "localhost.evil.example"])
def test_seed_guard_refuses_wildcard_and_hostname_suffix_spoofing(hostname):
    uri_host = f"[{hostname}]" if ":" in hostname else hostname
    with pytest.raises(SystemExit):
        require_local_nonproduction(
            Settings(
                mongodb_uri=f"mongodb://{uri_host}:27017/",
                mongodb_database="pin_cakes_demo",
                _env_file=None,
            )
        )


@pytest.mark.parametrize(
    ("environment", "uri", "database"),
    [
        ("production", "mongodb://localhost:27017/", "pin_cakes_demo"),
        ("development", "mongodb://mongo.example:27017/", "pin_cakes_demo"),
        ("development", "mongodb://localhost:27017/", "pin_cakes"),
        ("development", "mongodb://localhost:27017/", "pin_cakes_prod_demo"),
    ],
)
def test_seed_guard_refuses_unsafe_target(environment, uri, database):
    settings = Settings(
        environment=environment,
        mongodb_uri=uri,
        mongodb_database=database,
        _env_file=None,
    )
    with pytest.raises(SystemExit):
        require_local_nonproduction(settings)