package sqlsvc

import (
	"errors"
	"strings"
	"unicode"

	"github.com/querylane/querylane/backend/engine"
)

// Permit a narrow set of entry points. PostgreSQL's extended protocol
// enforces a single statement and the read-only transaction and grants
// govern nested statements and functions.
func validateReadOnlyStatement(statement string) error {
	firstKeyword, hasMultipleStatements, err := inspectSQLStatement(statement)
	if err != nil {
		return engine.NewInvalidQueryError("statement", err.Error())
	}

	if firstKeyword == "" {
		return engine.NewInvalidQueryError("statement", "enter a read-only SQL statement")
	}

	if hasMultipleStatements {
		return engine.NewInvalidQueryError("statement", "Run one statement at a time: the SQL workbench accepts a single read-only statement.")
	}

	switch firstKeyword {
	case "SELECT", "WITH", "VALUES", "TABLE", "SHOW":
		return nil
	default:
		return engine.NewInvalidQueryError(
			"statement",
			firstKeyword+" statements are not allowed: the SQL workbench is read-only. Start with SELECT, WITH, VALUES, TABLE or SHOW.",
		)
	}
}

func inspectSQLStatement(statement string) (string, bool, error) {
	var (
		firstKeyword  string
		sawTerminator bool
	)

	for index := 0; index < len(statement); {
		char := statement[index]

		switch {
		case isSQLSpace(char):
			index++
		case char == '-' && index+1 < len(statement) && statement[index+1] == '-':
			index = skipLineComment(statement, index+2)
		case char == '/' && index+1 < len(statement) && statement[index+1] == '*':
			var ok bool

			index, ok = skipBlockComment(statement, index+2)
			if !ok {
				return "", false, errors.New("unterminated block comment")
			}
		case sawTerminator:
			return firstKeyword, true, nil
		case firstKeyword == "" && !isIdentStart(char):
			return "", false, errors.New("expected a read-only SQL keyword")
		case (char == 'e' || char == 'E') && index+1 < len(statement) && statement[index+1] == '\'':
			var ok bool

			index, ok = skipQuoted(statement, index+2, '\'', true)
			if !ok {
				return "", false, errors.New("unterminated escape string literal")
			}
		case char == '\'':
			var ok bool

			index, ok = skipQuoted(statement, index+1, '\'', false)
			if !ok {
				return "", false, errors.New("unterminated string literal")
			}
		case char == '"':
			var ok bool

			index, ok = skipQuoted(statement, index+1, '"', false)
			if !ok {
				return "", false, errors.New("unterminated quoted identifier")
			}
		case char == '$':
			end, ok := skipDollarQuotedString(statement, index)
			if ok {
				index = end
			} else {
				index++
			}
		case char == ';':
			sawTerminator = true
			index++
		case isIdentStart(char):
			start := index

			index++
			for index < len(statement) && isIdentPart(statement[index]) {
				index++
			}

			if firstKeyword == "" {
				firstKeyword = strings.ToUpper(statement[start:index])
			}
		default:
			index++
		}
	}

	return firstKeyword, false, nil
}

func isSQLSpace(char byte) bool {
	switch char {
	case ' ', '\t', '\n', '\r', '\f':
		return true
	default:
		return false
	}
}

func isIdentStart(char byte) bool {
	return char == '_' || unicode.IsLetter(rune(char))
}

func isIdentPart(char byte) bool {
	return char == '_' || char == '$' || unicode.IsLetter(rune(char)) || unicode.IsDigit(rune(char))
}

func skipLineComment(statement string, index int) int {
	for index < len(statement) && statement[index] != '\n' && statement[index] != '\r' {
		index++
	}

	return index
}

func skipBlockComment(statement string, index int) (int, bool) {
	depth := 1

	for index < len(statement) {
		if statement[index] == '/' && index+1 < len(statement) && statement[index+1] == '*' {
			depth++
			index += 2

			continue
		}

		if statement[index] == '*' && index+1 < len(statement) && statement[index+1] == '/' {
			depth--

			index += 2
			if depth == 0 {
				return index, true
			}

			continue
		}

		index++
	}

	return index, false
}

func skipQuoted(statement string, index int, quote byte, backslashEscapes bool) (int, bool) {
	for index < len(statement) {
		if backslashEscapes && statement[index] == '\\' {
			index += min(2, len(statement)-index)
			continue
		}

		if statement[index] != quote {
			index++
			continue
		}

		if index+1 < len(statement) && statement[index+1] == quote {
			index += 2
			continue
		}

		return index + 1, true
	}

	return index, false
}

func skipDollarQuotedString(statement string, index int) (int, bool) {
	endTagStart := index + 1
	for endTagStart < len(statement) && statement[endTagStart] != '$' {
		char := statement[endTagStart]
		if char != '_' && !unicode.IsLetter(rune(char)) && !unicode.IsDigit(rune(char)) {
			return index, false
		}

		endTagStart++
	}

	if endTagStart >= len(statement) || statement[endTagStart] != '$' {
		return index, false
	}

	tag := statement[index : endTagStart+1]

	closing := strings.Index(statement[endTagStart+1:], tag)
	if closing < 0 {
		return index, false
	}

	return endTagStart + 1 + closing + len(tag), true
}
