class Invalid(Exception):
    """Exceção para validações de regras de negócio e dados de entrada."""
    def __init__(self, message: str = '', extra: dict = None):
        super().__init__(message)
        self.extra = extra or {}

